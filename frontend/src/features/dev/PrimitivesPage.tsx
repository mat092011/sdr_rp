import { useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import {
  AlertDialog,
  Collapsible,
  Dialog,
  Menu,
  ScrollArea,
  ToggleGroup,
  ToggleGroupItem,
} from '../../components/ui/base';

/**
 * The design-system reference page: every token the app defines and every Base
 * UI primitive that has been skinned, on one screen, switchable between themes.
 *
 * It is the Phase 1 exit criterion made checkable. A token layer is only as good
 * as the ability to look at all of it at once — "success on light theme" is the
 * kind of thing nobody notices until it is next to the other eleven states.
 *
 * DEV ONLY. `App.tsx` mounts this behind `import.meta.env.DEV`, so it is absent
 * from the production bundle. It deliberately does not appear in
 * `seo/config.ts`'s `ROUTE_SLUGS`, so the prerender and sitemap never see it,
 * and it is not translated — it is a workbench, not a product surface.
 */

/*
  Every class below is spelled out in full rather than built as `bg-${s}-surface`.
  Tailwind scans source text and never sees an interpolated class name, so the
  templated form compiles to nothing and the swatch renders unstyled — which on
  *this* page would misrepresent the token layer it exists to demonstrate.
*/
const STATES = [
  { name: 'success', box: 'bg-success-surface border-success-border text-success-on', dot: 'bg-success' },
  { name: 'info', box: 'bg-info-surface border-info-border text-info-on', dot: 'bg-info' },
  { name: 'warning', box: 'bg-warning-surface border-warning-border text-warning-on', dot: 'bg-warning' },
  { name: 'danger', box: 'bg-danger-surface border-danger-border text-danger-on', dot: 'bg-danger' },
  { name: 'brand', box: 'bg-brand-surface border-brand-border text-brand-on', dot: 'bg-brand' },
] as const;

const TYPE_ROLES = [
  { name: 'display', cls: 'text-display' },
  { name: 'title', cls: 'text-title' },
  { name: 'heading', cls: 'text-heading' },
  { name: 'lead', cls: 'text-lead' },
  { name: 'body', cls: 'text-body' },
  { name: 'label', cls: 'text-label' },
  { name: 'caption', cls: 'text-caption' },
] as const;

const RADII = [
  { name: 'control', cls: 'rounded-control' },
  { name: 'card', cls: 'rounded-card' },
  { name: 'panel', cls: 'rounded-panel' },
  { name: 'pill', cls: 'rounded-pill' },
] as const;

const ELEVATIONS = [
  { name: 'shadow-card', cls: 'shadow-card' },
  { name: 'shadow-popover', cls: 'shadow-popover' },
  { name: 'shadow-modal', cls: 'shadow-modal' },
] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-12">
      <h2 className="text-heading font-semibold text-content-primary mb-1">{title}</h2>
      {hint && <p className="text-label text-content-muted mb-4 max-w-2xl">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function PrimitivesPage() {
  const { theme, toggle } = useTheme();
  const [mode, setMode] = useState<string[]>(['train']);

  return (
    <div className="min-h-screen bg-surface-page text-content-primary px-6 py-10">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-title font-bold">Design system</h1>
            <p className="text-body text-content-secondary mt-2">
              Tokens and skinned primitives. Flip the theme — everything here must stay legible in
              both.
            </p>
          </div>
          <button
            onClick={toggle}
            className="shrink-0 rounded-control border border-brand-border bg-surface-card px-3 py-2 text-label hover:bg-brand-surface transition-colors"
          >
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
        </header>

        <Section
          title="Semantic state"
          hint="Each state is a surface, a border and an on-surface text colour. Reach for the triple; the solid is for dots and bars."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {STATES.map((s) => (
              <div key={s.name} className={`rounded-card border p-4 ${s.box}`}>
                <div className="flex items-center gap-2">
                  <span className={`inline-block size-2.5 rounded-pill ${s.dot}`} />
                  <span className="text-label font-semibold">{s.name}</span>
                </div>
                <p className="text-caption mt-2 opacity-90">
                  bg-{s.name}-surface · border-{s.name}-border · text-{s.name}-on
                </p>
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Type scale"
          hint="Named for the role, each carrying its own line-height and tracking. Tailwind's text-xs…7xl are untouched and still used by screens awaiting redesign."
        >
          <div className="space-y-3 rounded-card border border-brand-border bg-surface-card p-5">
            {TYPE_ROLES.map((role) => (
              <div key={role.name} className="flex items-baseline gap-4 border-b border-brand-border/50 pb-3 last:border-0">
                <code className="w-20 shrink-0 text-caption text-content-faint">{role.name}</code>
                <span className={`${role.cls} text-content-primary truncate`}>
                  Close the loop on Tuesday
                </span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Radii and elevation" hint="Named for what they wrap, not for a size.">
          <div className="flex flex-wrap gap-4">
            {RADII.map((r) => (
              <div
                key={r.name}
                className={`${r.cls} border border-brand-border bg-surface-card px-5 py-4 text-label`}
              >
                {r.name}
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-5">
            {ELEVATIONS.map((e) => (
              <div key={e.name} className={`rounded-card bg-surface-card px-5 py-4 text-label ${e.cls}`}>
                {e.name}
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Toggle group"
          hint="One tab stop, arrow keys move between items — the Train ⇄ Agent mode switch."
        >
          <ToggleGroup value={mode} onValueChange={setMode}>
            <ToggleGroupItem value="train">Train</ToggleGroupItem>
            <ToggleGroupItem value="agent">Agent</ToggleGroupItem>
          </ToggleGroup>
          <p className="text-caption text-content-muted mt-2">selected: {mode.join(', ') || 'none'}</p>
        </Section>

        <Section title="Menu" hint="Positioner flips and shifts against the viewport, so it never clips.">
          <Menu.Root>
            <Menu.Trigger className="rounded-control border border-brand-border bg-surface-card px-3 py-2 text-label hover:bg-brand-surface transition-colors">
              Account
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={6}>
                <Menu.Popup>
                  {/* GroupLabel reads MenuGroupContext, so it throws outside a Group —
                      it is the label *of* a group, not a standalone heading. */}
                  <Menu.Group>
                    <Menu.GroupLabel>Signed in</Menu.GroupLabel>
                    <Menu.Item>Profile</Menu.Item>
                    <Menu.Item>Team admin</Menu.Item>
                  </Menu.Group>
                  <Menu.Separator />
                  <Menu.Item>Sign out</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Section>

        <Section title="Collapsible" hint="Animates to measured height — no max-height guess.">
          <div className="max-w-xs rounded-card border border-brand-border bg-surface-card p-2">
            <Collapsible.Root>
              <Collapsible.Trigger>Campaigns</Collapsible.Trigger>
              <Collapsible.Panel>
                <div className="px-3 pb-2 pt-1 text-label text-content-muted space-y-1">
                  <p>Active</p>
                  <p>History</p>
                  <p>Templates</p>
                </div>
              </Collapsible.Panel>
            </Collapsible.Root>
          </div>
        </Section>

        <Section title="Scroll area" hint="Same scrollbar on every platform, including Firefox.">
          <ScrollArea className="h-32 max-w-xs rounded-card border border-brand-border bg-surface-card">
            <div className="p-3 text-label text-content-secondary space-y-2">
              {Array.from({ length: 12 }, (_, i) => (
                <p key={i}>Prospect {i + 1}</p>
              ))}
            </div>
          </ScrollArea>
        </Section>

        <Section
          title="Dialog and alert dialog"
          hint="Focus is trapped while open and restored to the trigger on close; scroll is locked. The alert dialog deliberately does not close on Esc or an outside click."
        >
          <div className="flex flex-wrap gap-3">
            <Dialog.Root>
              <Dialog.Trigger className="rounded-control bg-brand-surface border border-brand-border text-brand-on px-4 py-2 text-label font-medium">
                Open dialog
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop />
                <Dialog.Popup>
                  <Dialog.Title>Rename campaign</Dialog.Title>
                  <Dialog.Description>
                    Tab around — focus cannot leave this dialog, and returns to the button when it
                    closes.
                  </Dialog.Description>
                  <input
                    className="mt-4 w-full rounded-control border border-brand-border bg-surface-input px-3 py-2 text-body"
                    defaultValue="Q3 outbound"
                  />
                  <div className="mt-6 flex justify-end gap-2">
                    <Dialog.Close className="rounded-control px-4 py-2 text-label text-content-muted hover:text-content-primary">
                      Cancel
                    </Dialog.Close>
                    <Dialog.Close className="rounded-control bg-brand-surface border border-brand-border text-brand-on px-4 py-2 text-label font-medium">
                      Save
                    </Dialog.Close>
                  </div>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>

            <AlertDialog.Root>
              <AlertDialog.Trigger className="rounded-control bg-danger px-4 py-2 text-label font-semibold text-white">
                Delete tenant
              </AlertDialog.Trigger>
              <AlertDialog.Portal>
                <AlertDialog.Backdrop />
                <AlertDialog.Popup>
                  <AlertDialog.Title>Delete this tenant?</AlertDialog.Title>
                  <AlertDialog.Description>
                    This removes the workspace and every user in it. It cannot be undone.
                  </AlertDialog.Description>
                  <div className="mt-6 flex justify-end gap-2">
                    <AlertDialog.Close className="rounded-control px-4 py-2 text-label text-content-muted hover:text-content-primary">
                      Cancel
                    </AlertDialog.Close>
                    <AlertDialog.Close className="rounded-control bg-danger px-4 py-2 text-label font-semibold text-white">
                      Delete
                    </AlertDialog.Close>
                  </div>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </div>
        </Section>
      </div>
    </div>
  );
}
