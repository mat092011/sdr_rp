import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RegistryStatus } from '../../../../types';

/**
 * The parts every reviewed-registry screen shares.
 *
 * Capabilities, proof units and buyer segments are the same screen three times:
 * a draft/reviewed list, a badge, edit-approve-delete, and a form over a wide
 * row. `toList` and the status palette were literal copies in all three files,
 * and each carried its own near-identical mutation block.
 *
 * What is *not* shared is the field set and the card summary — those differ per
 * entity and pretending otherwise would be a worse abstraction than the
 * duplication. Fields come in as a schema; the summary comes in as a node.
 */

/** editingId sentinel for "the form is open for a row that does not exist yet". */
export const NEW_ROW = 'new';

/** Comma-separated input <-> string[], so lists stay editable as plain text. */
export function toList(value: string): string[] {
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

export const STATUS_STYLE: Record<RegistryStatus, { bg: string; border: string; text: string }> = {
  reviewed: { bg: 'rgb(var(--ok-rgb) / 0.12)', border: 'rgb(var(--ok-rgb) / 0.3)', text: 'rgb(var(--ok-text))' },
  draft: { bg: 'rgb(var(--warn-rgb) / 0.12)', border: 'rgb(var(--warn-rgb) / 0.3)', text: 'rgb(var(--warn-text))' },
  archived: { bg: 'rgb(var(--info-rgb) / 0.1)', border: 'rgb(var(--info-rgb) / 0.25)', text: 'rgb(var(--info-text))' },
};

/** Minimal shape a registry API must expose. `update` is optional: proof has no edit path. */
export interface RegistryApi<T> {
  create: (input: never) => Promise<T>;
  update?: (id: string, input: never) => Promise<T>;
  setStatus: (id: string, status: RegistryStatus) => Promise<T>;
  remove: (id: string) => Promise<void>;
}

/**
 * Create / update / approve / delete against one registry.
 *
 * `setStatus` is deliberately a different call from `update`, mirroring the
 * gateway: editing content sends a row back to draft, so approving has to be
 * its own deliberate act rather than a side effect of saving.
 */
export function useRegistryMutations<T>(queryKey: readonly unknown[], api: RegistryApi<T>) {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey });

  const create = useMutation({ mutationFn: (input: never) => api.create(input) });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: never }) => {
      if (!api.update) throw new Error('This registry has no edit path');
      return api.update(id, input);
    },
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RegistryStatus }) => api.setStatus(id, status),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.remove(id), onSuccess: invalidate });

  return {
    create,
    update,
    setStatus,
    remove,
    invalidate,
    canEditRows: !!api.update,
    saving: create.isPending || update.isPending,
    busy: setStatus.isPending || remove.isPending,
  };
}

/** One editable field. `custom` exists for the capability multi-selects. */
export type FieldSchema<D> =
  | { key: keyof D & string; kind: 'text' | 'list' | 'number'; labelKey: string }
  | { key: keyof D & string; kind: 'textarea'; labelKey: string; rows?: number }
  | { key: keyof D & string; kind: 'checkbox'; labelKey: string }
  | { key: keyof D & string; kind: 'select'; labelKey: string; options: readonly string[]; optionPrefix?: string }
  | { kind: 'custom'; render: () => ReactNode }
  | { kind: 'group'; labelKey: string; hintKey?: string; fields: FieldSchema<D>[] };
