import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipProvider } from '../../../components/ui/base';
import { buildCalendar } from '../activity';
import type { ActivityDay } from '../../../types';

/**
 * The year grid (§2.4 item 3, decision 6): one combined calendar where a cell's intensity is the
 * day's *total* activity and the per-type breakdown lives in its tooltip.
 *
 * One grid rather than three is the decision that keeps the dashboard mode-neutral — a Train grid
 * beside an Agent grid would put the split back into the one screen that exists to rise above it.
 *
 * Colour is never the only carrier: every cell that has activity is a focusable control whose
 * `aria-label` and tooltip both spell the numbers out. Cells with nothing in them are inert
 * `aria-hidden` squares, so the tab ring is as long as the user's active days rather than 371
 * stops of "nothing happened".
 */

/**
 * Five steps of the brand hue. Deliberately not a Tailwind palette ramp: `--color-brand` is the one
 * colour that follows the runtime theme swap, so the grid keeps its relationship to the rest of the
 * app in both themes instead of being a blue patch pinned to the dark one.
 */
const LEVEL_CLASS = [
  'bg-brand/10',
  'bg-brand/30',
  'bg-brand/50',
  'bg-brand/75',
  'bg-brand',
] as const;

/**
 * Today, ringed. The grid ends on the Sunday of this week, so its last column carries days that have
 * not happened yet, and they were drawn exactly like days with no activity — a rep on a Wednesday
 * read four blank squares as four missed days. Future days are outlines now, and today has a ring:
 * the one square that is still the rep's to fill.
 */
const TODAY_CLASS = 'ring-2 ring-brand-on/70 ring-offset-1 ring-offset-surface-card';

export function ActivityCalendar({ days, end }: { days: ActivityDay[]; end: string }) {
  const { t, i18n } = useTranslation('dashboard');
  const calendar = useMemo(() => buildCalendar(days, end), [days, end]);

  const monthNames = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { month: 'short' }),
    [i18n.language],
  );
  const fullDate = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }),
    [i18n.language],
  );

  // Month names are read off a fixed 2020 calendar rather than the cell's own date: only the month
  // index matters here, and formatting a real cell date would drag the timezone question back in.
  const monthLabel = (month: number) => monthNames.format(new Date(Date.UTC(2020, month, 15)));

  // `Z` is not optional. Without it the string is parsed as local time, which is how a cell
  // labelled "21 August" ends up describing the 20th for anyone west of UTC.
  const label = (date: string) => fullDate.format(new Date(`${date}T00:00:00Z`));

  /**
   * "3 calls · 8 emails", skipping whatever did not happen.
   *
   * Three separately pluralised keys rather than one sentence with three counts in it: i18next
   * resolves a plural form from a single `count`, and Russian and Ukrainian need four forms each —
   * one key could only ever agree with one of the three numbers.
   */
  function parts(day: ActivityDay): string[] {
    return [
      day.calls > 0 ? t('calendar.calls', { count: day.calls }) : null,
      day.emails > 0 ? t('calendar.emails', { count: day.emails }) : null,
      day.research > 0 ? t('calendar.research', { count: day.research }) : null,
    ].filter((part): part is string => part !== null);
  }

  // Columns share the width instead of each being 11px. At a fixed 11px the year ran out at about
  // 1020px of a 1370px panel on a wide screen and left a third of the card empty beside it; as
  // fractions the grid fills whatever it is given, and a 9px floor still holds on a phone,
  // where the box scrolls instead of shrinking the cells past legibility.
  const columns = { gridTemplateColumns: `repeat(${calendar.weeks.length}, minmax(9px, 1fr))` };

  return (
    <TooltipProvider>
      {/* The grid is wider than a phone and does not reflow — a year of weeks has a fixed number of
          columns. Scrolling it inside its own box keeps the page itself from scrolling sideways. */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div>
          <div className="mb-1.5 grid gap-[3px]" style={columns}>
            {calendar.weeks.map((_, column) => {
              const month = calendar.months.find((entry) => entry.column === column);
              return (
                <div key={column} className="min-w-0">
                  {/* Absolutely nothing constrains a 3-letter month name to one column, so it is
                      allowed to overflow into the empty ones after it. */}
                  {month && (
                    <span className="block whitespace-nowrap text-caption leading-none text-content-muted">
                      {monthLabel(month.month)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid gap-[3px]" style={columns}>
            {calendar.weeks.map((week, column) => (
              <div key={column} className="flex min-w-0 flex-col gap-[3px]">
                {week.map((cell) =>
                  cell.day ? (
                    <Tooltip
                      key={cell.date}
                      content={
                        <span className="block">
                          <span className="block font-medium">
                            {label(cell.date)}
                          </span>
                          <span className="block text-content-muted">
                            {parts(cell.day).join(' · ')}
                          </span>
                        </span>
                      }
                    >
                      <button
                        type="button"
                        aria-label={t('calendar.dayLabel', {
                          date: label(cell.date),
                          summary: parts(cell.day).join(', '),
                        })}
                        aria-current={cell.date === end ? 'date' : undefined}
                        className={`aspect-square w-full rounded-[3px] transition-[box-shadow] duration-(--dur-fast) hover:ring-2 hover:ring-brand/60 ${LEVEL_CLASS[cell.level]} ${cell.date === end ? TODAY_CLASS : ''}`}
                      />
                    </Tooltip>
                  ) : (
                    <div
                      key={cell.date}
                      aria-hidden="true"
                      className={`aspect-square w-full rounded-[3px] ${
                        cell.date > end ? 'border border-dashed border-brand/15' : `${LEVEL_CLASS[0]} ${cell.date === end ? TODAY_CLASS : ''}`
                      }`}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end gap-1.5 text-caption text-content-muted">
        <span>{t('calendar.less')}</span>
        {LEVEL_CLASS.map((cls, level) => (
          <span key={level} aria-hidden="true" className={`size-[11px] rounded-[2px] ${cls}`} />
        ))}
        <span>{t('calendar.more')}</span>
      </div>
    </TooltipProvider>
  );
}
