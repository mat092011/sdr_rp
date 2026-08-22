import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { usageApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import { Spinner } from '../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
import { lastDay, summarize, type Range } from './activity';
import { StatTile } from './components/StatTile';
import { ActivityCalendar } from './components/ActivityCalendar';
import { RecentCalls } from './components/RecentCalls';

/**
 * The dashboard (§2.2, §2.4 item 3, `STITCH_BRIEF.md` D1) — mode-neutral, reached from the logo, and
 * a personal activity report for the signed-in seller.
 *
 * **What was deleted here is most of what it used to be.** The old screen was a launcher: an active
 * campaigns grid, a call-type + difficulty picker with a Start Training button, quick links to
 * Generate and Research, and three circular goal meters. Every one of those is now somewhere with a
 * better claim to it — the sidebar tree reaches campaigns and the tools in one click from any screen
 * (Phase 2), and the call setup belongs on `/train` where the call happens. Goals are gone outright
 * (§2.4 item 2): a target the product invented for you, that nothing else in the app ever referred
 * to again.
 *
 * That leaves one question — *what have I actually done?* — and one source of truth for it,
 * `GET /usage/activity`. The range control scopes the tiles; the calendar is always a year, because
 * a year grid narrowed to seven days is a row of squares, not a calendar.
 */

const RANGES: Range[] = ['all', '30d', '7d'];

function isRange(value: unknown): value is Range {
  return RANGES.includes(value as Range);
}

export function DashboardPage() {
  const { t } = useTranslation('dashboard');
  const { user } = useAuth();
  const [range, setRange] = useState<Range>('all');

  const { data, isLoading, error } = useQuery({
    queryKey: qk.usageActivity,
    queryFn: () => usageApi.getActivity(),
    enabled: !!user,
    ...USER_CONTENT_QUERY,
  });

  const days = useMemo(() => data?.days ?? [], [data]);
  const end = useMemo(() => lastDay(days), [days]);
  const totals = useMemo(() => summarize(days, range, end), [days, range, end]);

  const firstName = user?.name?.split(' ')[0] ?? t('greetingFallback');

  return (
    <div className="mx-auto w-[min(1200px,92%)] space-y-6 py-8">
      <header>
        <h1 className="text-heading font-semibold text-content-primary">
          {t('greeting', { name: firstName })}
        </h1>
        <p className="mt-0.5 text-label text-content-muted">{t('subtitle')}</p>
      </header>

      <section className="rounded-panel border border-brand-border bg-surface-card/60 p-5 backdrop-blur-card">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-label font-semibold text-content-primary">{t('activity.title')}</h2>
          <ToggleGroup
            value={[range]}
            /* Base UI models the value as an array even with `multiple: false`, so pressing the
               pressed half hands back `[]`. Ignored here for the same reason the mode toggle
               ignores it: there is no "no range". */
            onValueChange={(next) => {
              const picked = next[0];
              if (isRange(picked)) setRange(picked);
            }}
            aria-label={t('activity.rangeLabel')}
          >
            {RANGES.map((option) => (
              <ToggleGroupItem key={option} value={option} className="px-2.5 py-1 text-caption">
                {t(`activity.range.${option}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Spinner size="md" />
          </div>
        ) : error ? (
          <p className="rounded-card border border-danger-border bg-danger-surface px-4 py-3 text-label text-danger-on">
            {t('activity.failed')}
          </p>
        ) : (
          <>
            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <StatTile label={t('activity.tiles.calls')} value={totals.calls} />
              <StatTile label={t('activity.tiles.emails')} value={totals.emails} />
              <StatTile label={t('activity.tiles.research')} value={totals.research} />
              <StatTile label={t('activity.tiles.activeDays')} value={totals.activeDays} />
              <StatTile
                label={t('activity.tiles.currentStreak')}
                value={totals.currentStreak}
                suffix={t('activity.dayShort')}
              />
              <StatTile
                label={t('activity.tiles.longestStreak')}
                value={totals.longestStreak}
                suffix={t('activity.dayShort')}
              />
            </div>

            <ActivityCalendar days={days} end={end} />

            {days.length === 0 && (
              <p className="mt-4 text-center text-label text-content-muted">{t('activity.empty')}</p>
            )}
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-label font-semibold text-content-primary">{t('recentCalls')}</h2>
        <RecentCalls />
      </section>
    </div>
  );
}
