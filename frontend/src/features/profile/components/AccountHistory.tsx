import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { accountNoteApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../../lib/styles';
import { Section, Spinner } from '../../../components/ui';
import type { AccountNote } from '../../../types';

const KINDS = ['fact', 'reply', 'case'] as const;

/**
 * What the team already knows about an account.
 *
 * Deliberately a notebook, not a CRM: no sync, no ownership, no deal state. Those
 * need an integration this product does not have, and a half-built version would
 * block outreach on data nobody can supply. What it holds is the things that
 * otherwise only exist in one person's head — a reply that landed, a case that
 * fits, a fact worth not researching twice — and it reaches generation the next
 * time that company comes up.
 *
 * Any member can write here. Unlike the reviewed registries these are not claims
 * the product will make to a buyer; the prompts treat them as internal context
 * that must never be quoted back or passed off as research.
 */
export function AccountHistory() {
  const { t } = useTranslation('profile');
  const queryClient = useQueryClient();
  const [company, setCompany] = useState('');
  const [kind, setKind] = useState<AccountNote['kind']>('fact');
  const [note, setNote] = useState('');

  const { data: notes, isLoading } = useQuery({
    queryKey: qk.accountNotes,
    queryFn: () => accountNoteApi.list(),
    ...STATIC_QUERY,
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: qk.accountNotes });

  const createMutation = useMutation({
    mutationFn: () => accountNoteApi.create({ company: company.trim(), kind, note: note.trim() }),
    onSuccess: () => {
      setNote('');
      invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => accountNoteApi.remove(id),
    onSuccess: invalidate,
  });

  const rows = notes ?? [];

  // Grouped by company: the question this answers is always "what do we know
  // about them", never "what did we write down on Tuesday".
  const byCompany = rows.reduce<Record<string, AccountNote[]>>((acc, row) => {
    (acc[row.company] ??= []).push(row);
    return acc;
  }, {});

  return (
    <Section title={t('accountHistory.title')}>
      <p className="text-xs text-content-muted mb-4">{t('accountHistory.description')}</p>

      {isLoading ? (
        <Spinner />
      ) : (
        <>
          <div className="space-y-2 mb-4">
            <input
              className={inputClass}
              placeholder={t('accountHistory.fields.company')}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
            <div className="flex gap-2">
              <select
                className={inputClass}
                value={kind}
                onChange={(e) => setKind(e.target.value as AccountNote['kind'])}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`accountHistory.kind.${k}`)}
                  </option>
                ))}
              </select>
              <input
                className={inputClass}
                placeholder={t('accountHistory.fields.note')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <button
              className={btnXsPrimary}
              disabled={!company.trim() || !note.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? t('accountHistory.saving') : t('accountHistory.add')}
            </button>
          </div>

          {rows.length === 0 ? (
            <p className="text-xs text-content-faint italic">{t('accountHistory.empty')}</p>
          ) : (
            <div className="space-y-3">
              {Object.entries(byCompany).map(([name, companyNotes]) => (
                <div key={name} className="bg-surface-card border border-brand/15 rounded-xl p-3">
                  <p className="text-sm font-medium text-content-primary mb-1">{name}</p>
                  <ul className="space-y-1">
                    {companyNotes.map((n) => (
                      <li key={n.id} className="flex items-start justify-between gap-2">
                        <span className="text-xs text-content-secondary">
                          <span className="text-content-faint">{t(`accountHistory.kind.${n.kind}`)}: </span>
                          {n.note}
                        </span>
                        <button
                          className={`${btnXsSecondary} flex-shrink-0`}
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(n.id)}
                        >
                          {t('accountHistory.delete')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Section>
  );
}
