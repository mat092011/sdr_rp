import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tenantApi, userApi } from "../../../api/gateway";
import { qk } from "../../../api/queryKeys";
import { STATIC_QUERY } from "../../../api/queryDefaults";
import { Button, Modal, Spinner, ConfirmDialog } from "../../../components/ui";
import { formatDate } from "../../../lib/format";
import { canEditUser } from "../../../lib/roles";
import type { Tenant, User, UserRole } from "../../../types";
import { StatusBadge } from "./shared";
import { EditUserModal } from "./EditUserModal";
import { InviteModal } from "./InviteModal";
import { ConfirmSuperadminModal } from "./ConfirmSuperadminModal";

export function TenantUsersModal({
  tenant,
  onClose,
}: {
  tenant: Tenant;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [showInvite, setShowInvite] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [removingUser, setRemovingUser] = useState<User | null>(null);
  const [pendingSuperadmin, setPendingSuperadmin] = useState<User | null>(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: qk.tenantUsers(tenant.id),
    queryFn: () => tenantApi.getUsers(tenant.id),
  });

  // A user cannot change their own role or deactivate themselves (enforced server-side too).
  const { data: me } = useQuery({
    queryKey: qk.me,
    queryFn: () => userApi.getMe(),
    ...STATIC_QUERY,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      tenantApi.updateUser(tenant.id, userId, { isActive }),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: qk.tenantUsers(tenant.id),
      }),
  });

  const roleMutation = useMutation({
    mutationFn: ({
      userId,
      role,
      confirmSuperadmin,
    }: {
      userId: string;
      role: string;
      confirmSuperadmin?: boolean;
    }) => tenantApi.updateUser(tenant.id, userId, { role, confirmSuperadmin }),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: qk.tenantUsers(tenant.id),
      }),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => tenantApi.removeUser(tenant.id, userId),
    onSuccess: () => {
      setRemovingUser(null);
      void queryClient.invalidateQueries({
        queryKey: qk.tenantUsers(tenant.id),
      });
    },
  });

  return (
    <>
      {/* Was a hand-rolled `fixed inset-0` overlay: no focus trap, no Esc, no scroll
          lock, nothing inert behind it — Tab walked straight out of the dialog into
          the page underneath. `Modal` is Base UI's Dialog, which brings all of it.
          zIndex 50 rather than the default 60 so the dialogs this one opens — the
          remove confirmation at 60, Edit User and the superadmin confirmation at
          70 — still land on top of it. */}
      <Modal
        onClose={onClose}
        size="xl"
        zIndex={50}
        title={`Users — ${tenant.name}`}
        subtitle={`${users.length} of ${tenant.maxUsers} seats used`}
      >
        {/* Invite sits with the list it adds to rather than in the header, which
            `Modal` reserves for the title and its close button. */}
        <div className="mb-3 flex justify-end">
          <Button size="sm" onClick={() => setShowInvite(true)}>
            <svg
              className="size-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Invite
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-12 text-sm text-content-muted">
            No users. Invite the first one.
          </div>
        ) : (
          // `Modal`'s body scrolls vertically only. The table has a 640px floor, so
          // without this the row actions are simply clipped once the window is
          // narrower than the card — which the previous overlay avoided by putting
          // `overflow-auto` on its own wrapper.
          //
          // The height cap is what makes the sticky header below work at all. A box
          // with `overflow-x: auto` gets `overflow-y: auto` too — the pair cannot be
          // auto and visible — so this div, not `Modal`'s body, is what the header
          // sticks to. Uncapped it never scrolled vertically, the body scrolled
          // instead, and the header rode away with the rows it was labelling.
          //
          // The cap is the modal's own height less its chrome rather than a round
          // fraction of the viewport. `Modal` is `max-h-[85vh]`; measured, its title
          // block and padding take 124px and the Invite row above takes 56px, so
          // 180px is what this box has to give up to stay strictly shorter than the
          // body holding it — 12rem, with the spare 12px as margin. A flat `60vh`
          // was taller than that body below roughly 500px of viewport, which put a
          // second scroller inside the first.
          <div className="max-h-[calc(85vh-12rem)] overflow-auto">
            <table className="w-full min-w-[640px] text-sm">
              <caption className="sr-only">{`Users in ${tenant.name}`}</caption>
              <thead className="border-b border-brand/15 sticky top-0 bg-surface-card">
                <tr>
                  {["Name", "Email", "Role", "Status", "Last seen"].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="text-left px-4 py-3 font-medium text-content-muted"
                    >
                      {heading}
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand/10">
                {users.map((user: User) => {
                  const isSelf = user.id === me?.id;
                  const removable =
                    !isSelf &&
                    canEditUser(
                      (me?.role as UserRole | undefined) ?? null,
                      user.role,
                    );
                  return (
                    <tr key={user.id} className="hover:bg-brand/5">
                      <th
                        scope="row"
                        className="text-left px-4 py-3 font-medium text-content-primary"
                      >
                        {user.fullName ?? "—"}
                      </th>
                      <td className="px-4 py-3 text-content-muted text-xs">
                        {user.email}
                      </td>
                      <td className="px-4 py-3">
                        {isSelf ? (
                          <span className="text-xs text-content-secondary">
                            {user.role}{" "}
                            <span className="text-content-faint">(you)</span>
                          </span>
                        ) : (
                          // Native, not the shared `Select`: that one is a full-width
                          // field with a label shell, which would stretch this column.
                          // It did need an accessible name, though — a bare select in a
                          // row of identical selects announces only its value.
                          <select
                            aria-label={`Role for ${user.email}`}
                            value={user.role}
                            onChange={(e) => {
                              const nextRole = e.target.value;
                              if (
                                nextRole === "superadmin" &&
                                user.role !== "superadmin"
                              ) {
                                setPendingSuperadmin(user);
                                return;
                              }
                              roleMutation.mutate({
                                userId: user.id,
                                role: nextRole,
                              });
                            }}
                            className="text-xs border border-brand/20 rounded-sm px-2 py-1 focus:outline-hidden focus:ring-1 focus:ring-brand-600 bg-surface-input text-content-primary"
                          >
                            {["user", "admin", "owner", "superadmin"].map((role) => (
                              <option key={role} value={role}>
                                {role}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge active={user.isActive} />
                      </td>
                      <td className="px-4 py-3 text-content-muted text-xs tabular-nums">
                        {formatDate(user.lastSeenAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {/* Named per user, as in the global user table: the row your eye is
                            on was otherwise the only thing saying whose access this Remove
                            revokes. */}
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditingUser(user)}
                            aria-label={`Edit ${user.email}`}
                          >
                            Edit
                          </Button>
                          {isSelf ? (
                            <span className="text-xs font-medium px-2.5 py-1 text-content-faint">
                              You
                            </span>
                          ) : (
                            // Deactivating used to be red and activating green, drawn with
                            // inline `rgb(var(--bad-rgb))`. Both are reversible and the
                            // Status column already says which state the row is in, so the
                            // colour was duplicating it. One red per row now, on Remove,
                            // which is the row's destructive action.
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                toggleMutation.mutate({
                                  userId: user.id,
                                  isActive: !user.isActive,
                                })
                              }
                              aria-label={`${user.isActive ? "Deactivate" : "Activate"} ${user.email}`}
                            >
                              {user.isActive ? "Deactivate" : "Activate"}
                            </Button>
                          )}
                          {removable && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setRemovingUser(user)}
                              aria-label={`Remove ${user.email} from ${tenant.name}`}
                            >
                              Remove
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {showInvite && (
        <InviteModal
          tenantId={tenant.id}
          callerRole="superadmin"
          onClose={() => setShowInvite(false)}
        />
      )}
      {editingUser && (
        <EditUserModal
          user={editingUser}
          tenantId={tenant.id}
          onClose={() => setEditingUser(null)}
        />
      )}
      {removingUser && (
        <ConfirmDialog
          title="Remove user from tenant?"
          body={`${removingUser.fullName || removingUser.email} will become unassigned (not deleted) and can be re-assigned later.`}
          confirmLabel="Remove"
          cancelLabel="Cancel"
          isPending={removeMutation.isPending}
          onConfirm={() => removeMutation.mutate(removingUser.id)}
          onCancel={() => setRemovingUser(null)}
        />
      )}
      {pendingSuperadmin && (
        <ConfirmSuperadminModal
          email={pendingSuperadmin.email}
          isPending={roleMutation.isPending}
          onConfirm={() =>
            roleMutation.mutate(
              {
                userId: pendingSuperadmin.id,
                role: "superadmin",
                confirmSuperadmin: true,
              },
              { onSuccess: () => setPendingSuperadmin(null) },
            )
          }
          onCancel={() => setPendingSuperadmin(null)}
        />
      )}
    </>
  );
}
