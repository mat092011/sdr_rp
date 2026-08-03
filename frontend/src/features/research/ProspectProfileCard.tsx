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
      <dt className="text-xs text-content-faint font-medium">{label}</dt>
      <dd className="text-sm text-content-secondary">{value}</dd>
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
    <Card className="rounded-xl p-4 mb-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <h3 className="text-sm font-semibold text-content-primary">{t('profile.title')}</h3>
        <span
          className="flex-shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-content-muted"
          style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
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
            <p className="text-sm text-content-secondary leading-relaxed mb-3">{person.headline}</p>
          )}

          {past.length > 0 && (
            <div className="mb-3">
              <p className="text-xs text-content-faint font-medium mb-1">{t('profile.previousRoles')}</p>
              <ul className="text-sm text-content-secondary space-y-0.5">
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
          className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3"
          style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
        >
          <Fact label={t('profile.company')} value={org.name} />
          <Fact label={t('profile.industry')} value={org.industry} />
          <Fact label={t('profile.employees')} value={org.employeeCount} />
          <Fact label={t('profile.hq')} value={org.location} />
          <Fact label={t('profile.founded')} value={org.foundedYear} />
          <Fact label={t('profile.domain')} value={org.domain} />
        </dl>
      )}

      <p className="text-xs text-content-faint mt-3">{t('profile.footnote')}</p>
    </Card>
  );
}
