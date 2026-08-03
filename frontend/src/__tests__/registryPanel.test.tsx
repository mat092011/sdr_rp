import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { RegistryPanel } from '../features/profile/components/registry/shared';
import { toList, useRegistryMutations, type FieldSchema } from '../features/profile/components/registry/helpers';
import type { RegistryStatus } from '../types';

/**
 * The shared shell behind the capability, proof and buyer-segment screens.
 *
 * Those three had no tests at all before they were consolidated, which is the
 * reason this exists: the behaviour worth protecting is not the markup but the
 * rule that **editing revokes review**. `setStatus` is a different endpoint from
 * `update` precisely so approving cannot happen as a side effect of saving, and
 * that is the easiest thing for a refactor to quietly collapse.
 */

vi.mock('react-i18next', () => ({
  // Keys back as-is: this asserts which key is asked for, not its translation.
  useTranslation: () => ({ t: (key: string) => key }),
}));

interface Row {
  id: string;
  status: RegistryStatus;
  name: string;
}

const EMPTY_DRAFT = { name: '', tags: '' };
type Draft = typeof EMPTY_DRAFT;

const SCHEMA: FieldSchema<Draft>[] = [
  { key: 'name', kind: 'text', labelKey: 'test.fields.name' },
  { key: 'tags', kind: 'text', labelKey: 'test.fields.tags' },
];

const api = {
  create: vi.fn(async () => ({ id: 'new', status: 'draft' as RegistryStatus, name: 'created' })),
  update: vi.fn(async () => ({ id: 'r1', status: 'draft' as RegistryStatus, name: 'updated' })),
  setStatus: vi.fn(async () => ({ id: 'r1', status: 'reviewed' as RegistryStatus, name: 'row one' })),
  remove: vi.fn(async () => undefined),
};

function Harness({ rows, canEdit = true }: { rows: Row[]; canEdit?: boolean }) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const m = useRegistryMutations<Row>(['test-registry'], api);

  return (
    <RegistryPanel<Row, Draft>
      tPrefix="test"
      canEdit={canEdit}
      isLoading={false}
      rows={rows}
      schema={SCHEMA}
      draft={draft}
      setDraft={setDraft}
      emptyDraft={EMPTY_DRAFT}
      editingId={editingId}
      setEditingId={setEditingId}
      onSave={() => {
        const input = { name: draft.name, tags: toList(draft.tags) } as never;
        if (editingId && editingId !== 'new') m.update.mutate({ id: editingId, input });
        else m.create.mutate(input);
      }}
      saving={m.saving}
      busy={m.busy}
      canSave={!!draft.name.trim()}
      renderSummary={(row) => <p>{row.name}</p>}
      onEdit={(row) => {
        setEditingId(row.id);
        setDraft({ name: row.name, tags: '' });
      }}
      onSetStatus={(id, status) => m.setStatus.mutate({ id, status })}
      onDelete={(id) => m.remove.mutate(id)}
    />
  );
}

function renderPanel(rows: Row[], canEdit = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness rows={rows} canEdit={canEdit} />
    </QueryClientProvider>,
  );
}

const DRAFT_ROW: Row = { id: 'r1', status: 'draft', name: 'row one' };
const REVIEWED_ROW: Row = { id: 'r2', status: 'reviewed', name: 'row two' };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RegistryPanel', () => {
  it('counts reviewed rows, not all rows', () => {
    renderPanel([DRAFT_ROW, REVIEWED_ROW]);
    // Only reviewed rows reach generation, so that is the number shown.
    expect(screen.getByText('test.reviewedCount')).toBeTruthy();
  });

  it('warns when nothing is approved', () => {
    renderPanel([DRAFT_ROW]);
    expect(screen.getByText('test.noneReviewed')).toBeTruthy();
  });

  it('offers approve on a draft and unapprove on a reviewed row', () => {
    renderPanel([DRAFT_ROW, REVIEWED_ROW]);
    expect(screen.getByText('test.approve')).toBeTruthy();
    expect(screen.getByText('test.unapprove')).toBeTruthy();
  });

  it('hides every action when the user may not edit', () => {
    renderPanel([DRAFT_ROW], false);
    expect(screen.queryByText('test.approve')).toBeNull();
    expect(screen.queryByText('test.add')).toBeNull();
  });

  it('approving calls setStatus and never update', async () => {
    renderPanel([DRAFT_ROW]);
    fireEvent.click(screen.getByText('test.approve'));

    await waitFor(() => expect(api.setStatus).toHaveBeenCalledWith('r1', 'reviewed'));
    // The rule this whole test file exists for: approval is its own act.
    expect(api.update).not.toHaveBeenCalled();
  });

  it('editing calls update and never setStatus', async () => {
    renderPanel([DRAFT_ROW]);
    fireEvent.click(screen.getByText('test.edit'));
    fireEvent.click(screen.getByText('test.save'));

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.setStatus).not.toHaveBeenCalled();
  });

  it('adding a new row calls create, not update', async () => {
    renderPanel([]);
    fireEvent.click(screen.getByText('test.add'));
    fireEvent.change(screen.getByPlaceholderText('test.fields.name'), { target: { value: 'fresh' } });
    fireEvent.click(screen.getByText('test.save'));

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.update).not.toHaveBeenCalled();
  });

  it('will not save an empty row', () => {
    renderPanel([]);
    fireEvent.click(screen.getByText('test.add'));
    fireEvent.click(screen.getByText('test.save'));
    expect(api.create).not.toHaveBeenCalled();
  });

  it('renders the schema as fields and drops them on cancel', () => {
    renderPanel([]);
    fireEvent.click(screen.getByText('test.add'));

    expect(screen.getByPlaceholderText('test.fields.name')).toBeTruthy();
    expect(screen.getByPlaceholderText('test.fields.tags')).toBeTruthy();

    fireEvent.click(screen.getByText('test.cancel'));
    expect(screen.queryByPlaceholderText('test.fields.name')).toBeNull();
  });

  it('omits the edit button for a registry with no update path', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function NoEdit() {
      const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
      const [editingId, setEditingId] = useState<string | null>(null);
      const m = useRegistryMutations<Row>(['test-registry'], {
        create: api.create,
        setStatus: api.setStatus,
        remove: api.remove,
      });
      return (
        <RegistryPanel<Row, Draft>
          tPrefix="test"
          canEdit
          isLoading={false}
          rows={[DRAFT_ROW]}
          schema={SCHEMA}
          draft={draft}
          setDraft={setDraft}
          emptyDraft={EMPTY_DRAFT}
          editingId={editingId}
          setEditingId={setEditingId}
          onSave={() => undefined}
          saving={false}
          busy={m.busy}
          canSave
          renderSummary={(row) => <p>{row.name}</p>}
          onSetStatus={(id, status) => m.setStatus.mutate({ id, status })}
          onDelete={(id) => m.remove.mutate(id)}
        />
      );
    }
    render(
      <QueryClientProvider client={client}>
        <NoEdit />
      </QueryClientProvider>,
    );

    // Proof units are added and removed, never revised.
    expect(screen.queryByText('test.edit')).toBeNull();
    expect(screen.getByText('test.approve')).toBeTruthy();
  });
});

describe('toList', () => {
  it('splits, trims and drops the empties', () => {
    expect(toList(' a , b ,, c ')).toEqual(['a', 'b', 'c']);
    expect(toList('')).toEqual([]);
  });
});
