import type { ActivityDay } from '../../types';

/**
 * Everything the dashboard computes from `GET /usage/activity`.
 *
 * Kept out of the components on purpose: streaks, quartile thresholds and calendar geometry are
 * exactly the kind of arithmetic that is wrong by one and looks plausible on screen. Here they are
 * pure functions over plain data, and `__tests__/dashboardActivity.test.ts` pins them.
 *
 * **Dates never become `Date` objects with a time in them.** A day is a `YYYY-MM-DD` string, and
 * arithmetic on it goes through `dayNumber` / `dayString`, which are UTC-only. Parsing
 * `new Date('2026-08-22')` gives UTC midnight but `.getDate()` reads it back in local time, so west
 * of UTC every cell in the grid lands one day early — the classic version of this bug, and invisible
 * to anyone testing in Europe.
 */

const MS_PER_DAY = 86_400_000;

/** Days since the epoch, from a `YYYY-MM-DD` string. Timezone-free by construction. */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/** The inverse of `dayNumber`. */
export function dayString(n: number): string {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Today in the *browser's* calendar, as a day string. */
export function todayString(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type Range = 'all' | '30d' | '7d';

export interface ActivityTotals {
  calls: number;
  emails: number;
  research: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
}

export function total(day: ActivityDay): number {
  return day.calls + day.emails + day.research;
}

/**
 * The last day the grid should show.
 *
 * `max(browser today, newest day in the data)` rather than just today, because the two calendars can
 * disagree: the counts are grouped in the database's timezone and this runs in the reader's. Taking
 * the later of the two costs at most one empty column and guarantees a day the server counted can
 * never fall off the end of the grid.
 */
export function lastDay(days: ActivityDay[], now = new Date()): string {
  const today = todayString(now);
  const newest = days.length > 0 ? days[days.length - 1].date : today;
  return newest > today ? newest : today;
}

function windowStart(range: Range, end: string): string | null {
  if (range === 'all') return null;
  const span = range === '30d' ? 30 : 7;
  return dayString(dayNumber(end) - (span - 1));
}

/** The subset of `days` inside the selected range, `days` being sorted ascending. */
export function inRange(days: ActivityDay[], range: Range, end: string): ActivityDay[] {
  const start = windowStart(range, end);
  if (start === null) return days;
  return days.filter((day) => day.date >= start && day.date <= end);
}

/**
 * The six stat tiles.
 *
 * Streaks are computed over the *selected* window, like every other tile — a "current streak" that
 * ignored the 7-day filter while the numbers beside it honoured it would be reporting two different
 * questions in one row.
 */
export function summarize(days: ActivityDay[], range: Range, end: string): ActivityTotals {
  const scoped = inRange(days, range, end);
  const active = new Set(scoped.map((day) => day.date));

  let longestStreak = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of scoped) {
    const n = dayNumber(day.date);
    run = previous !== null && n === previous + 1 ? run + 1 : 1;
    previous = n;
    if (run > longestStreak) longestStreak = run;
  }

  // Counted back from today, and from yesterday when today is still empty. Ending the streak at the
  // first idle hour of the morning would be technically defensible and would feel like a bug.
  const endNumber = dayNumber(end);
  let cursor = active.has(end) ? endNumber : endNumber - 1;
  let currentStreak = 0;
  while (active.has(dayString(cursor))) {
    currentStreak += 1;
    cursor -= 1;
  }

  return {
    calls: scoped.reduce((sum, day) => sum + day.calls, 0),
    emails: scoped.reduce((sum, day) => sum + day.emails, 0),
    research: scoped.reduce((sum, day) => sum + day.research, 0),
    activeDays: active.size,
    currentStreak,
    longestStreak,
  };
}

/**
 * The three cut-points between the four filled cell levels, taken from the days that actually have
 * activity.
 *
 * Not `total / max * 4`: one 40-call day would push a year of ones and twos into the palest step and
 * the grid would read as empty. Quartiles of the observed distribution keep it legible whatever the
 * scale of use, which is why GitHub's does the same.
 *
 * Forced strictly increasing with a floor of 2/3/4, so a user whose every day is a single call still
 * gets a grid of level-1 cells rather than four bands that all mean "one".
 */
export function thresholds(days: ActivityDay[]): [number, number, number] {
  const totals = days.map(total).filter((n) => n > 0).sort((a, b) => a - b);
  if (totals.length === 0) return [2, 3, 4];
  const quantile = (fraction: number) =>
    totals[Math.min(totals.length - 1, Math.floor(totals.length * fraction))];
  const first = Math.max(2, quantile(0.4));
  const second = Math.max(first + 1, quantile(0.7));
  const third = Math.max(second + 1, quantile(0.9));
  return [first, second, third];
}

/** 0 (nothing happened) through 4 (the busiest band). */
export function levelFor(dayTotal: number, cuts: [number, number, number]): 0 | 1 | 2 | 3 | 4 {
  if (dayTotal <= 0) return 0;
  if (dayTotal < cuts[0]) return 1;
  if (dayTotal < cuts[1]) return 2;
  if (dayTotal < cuts[2]) return 3;
  return 4;
}

export interface CalendarCell {
  date: string;
  day: ActivityDay | null;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface Calendar {
  /** Sunday-first columns, oldest first. The first and last may be partial. */
  weeks: CalendarCell[][];
  /** `{ column, label }` for each month that starts inside the grid. */
  months: { column: number; month: number }[];
}

/** How many days the year grid spans. 53 weeks so the first and last month both appear whole. */
export const CALENDAR_DAYS = 371;

/**
 * The year grid: 53 columns of 7, ending on the week containing `end`.
 *
 * Padded forward to a whole week so the last column is full height — a ragged final column reads as
 * a rendering fault rather than as "the week is not over yet". Those future cells are marked level 0
 * like any other empty day; nothing distinguishes "no activity" from "has not happened", because on
 * a grid of squares nothing usefully could.
 */
export function buildCalendar(days: ActivityDay[], end: string): Calendar {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const cuts = thresholds(days);

  const endNumber = dayNumber(end);
  // Sunday of the week `end` falls in, so the grid always ends on a column boundary.
  const endOfWeek = endNumber + (6 - new Date(endNumber * MS_PER_DAY).getUTCDay());
  const start = endOfWeek - (CALENDAR_DAYS - 1);

  const weeks: CalendarCell[][] = [];
  const months: { column: number; month: number }[] = [];
  let seenMonth = -1;

  for (let column = 0; column * 7 < CALENDAR_DAYS; column += 1) {
    const week: CalendarCell[] = [];
    for (let row = 0; row < 7; row += 1) {
      const date = dayString(start + column * 7 + row);
      const day = byDate.get(date) ?? null;
      week.push({ date, day, level: day ? levelFor(total(day), cuts) : 0 });
    }
    // Labelled from the first row of the column, so a label sits above the column where its month
    // begins rather than above the column that happens to contain the 1st in some other row.
    const month = Number(week[0].date.slice(5, 7)) - 1;
    if (month !== seenMonth) {
      months.push({ column, month });
      seenMonth = month;
    }
    weeks.push(week);
  }

  return { weeks, months };
}
