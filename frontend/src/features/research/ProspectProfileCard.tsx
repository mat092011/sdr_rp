import { useTranslation } from 'react-i18next';
import type { ProspectProfile, ProspectRole } from '../../types';
import { Card } from '../../components/ui';

interface Props {
  profile: ProspectProfile;
}

/** "2023-04 – present" / "2019-01 – 2022-08" / "" when the provider gave no dates. */
function tenure(role: ProspectRole): string {
  const from = role.startDate ? role.startDate.slice(0, 7) : null;
  if (!from) return '';
  const to = role.current ? 'present' : role.endDate ? role.endDate.slice(0, 7) : null;
  return to ? `${from} – ${to}` : from;
}

function roleLabel(role: ProspectRole): string {
  return [role.title, role.organization].filter(Boolean).join(' · ');
}

function Fact({ label, value }: { label: string; value: string | number | null }) {
  if (value === null || value === '' ) return null;
  return (
    <div>
      <dt className="text-caption font-medium text-content-muted">{label}</dt>
      <dd className="text-label text-content-secondary">{value}</dd>
    </div>
  );
}

/**
 * Facts resolved from the submitted LinkedIn URL through a licensed data provider.
 * Deliberately styled apart from SignalCard's Verified badge: this is provider data
 * used to pin down the right entity and buyer role, not a sourced event.
 */
export function ProspectProfileCard({ profile }: Props) {
  const { t } = useTranslation('research');
  const person = profile.person;
  const org = profile.organization;
  const current = person?.employmentHistory.find((r) => r.current) ?? null;
  const past = (person?.employmentHistory ?? []).filter((r) => !r.current).slice(0, 4);

  return (
    <Card className="mb-4 rounded-panel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <h2 className="text-label font-semibold text-content-primary">{t('profile.title')}</h2>
        <span
          className="inline-flex shrink-0 items-center rounded-pill border border-brand-border bg-brand-surface px-2 py-0.5 text-caption font-medium text-content-secondary"
          title={t('profile.providerHint')}
        >
          {t('profile.provider')}
        </span>
      </div>

      {person && (
        <>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
            <Fact label={t('profile.name')} value={person.fullName} />
            <Fact label={t('profile.jobTitle')} value={person.title} />
            <Fact label={t('profile.seniority')} value={person.seniority} />
            <Fact label={t('profile.department')} value={person.departments.join(', ')} />
            <Fact label={t('profile.location')} value={person.location} />
            <Fact
              label={t('profile.currentRole')}
              value={current ? [roleLabel(current), tenure(current)].filter(Boolean).join(' — ') : null}
            />
          </dl>

          {person.headline && (
            <p className="mb-3 max-w-[70ch] text-label leading-relaxed text-content-secondary">{person.headline}</p>
          )}

          {past.length > 0 && (
            <div className="mb-3">
              <p className="mb-1 text-caption font-medium text-content-muted">{t('profile.previousRoles')}</p>
              <ul className="space-y-0.5 text-label text-content-secondary">
                {past.map((role, i) => (
                  <li key={i}>
                    {roleLabel(role)}
                    {tenure(role) && <span className="text-content-faint"> — {tenure(role)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {org && (
        <dl
          className="grid grid-cols-2 gap-3 border-t border-brand-border pt-3 sm:grid-cols-3"
        >
          <Fact label={t('profile.company')} value={org.name} />
          <Fact label={t('profile.industry')} value={org.industry} />
          <Fact label={t('profile.employees')} value={org.employeeCount} />
          <Fact label={t('profile.hq')} value={org.location} />
          <Fact label={t('profile.founded')} value={org.foundedYear} />
          <Fact label={t('profile.domain')} value={org.domain} />
        </dl>
      )}

      <p className="mt-3 text-caption text-content-muted">{t('profile.footnote')}</p>
    </Card>
  );
}
