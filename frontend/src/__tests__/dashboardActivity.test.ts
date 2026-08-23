import { describe, it, expect } from 'vitest';
import {
  buildCalendar,
  CALENDAR_DAYS,
  dayNumber,
  dayString,
  inRange,
  lastDay,
  levelFor,
  summarize,
  thresholds,
  todayString,
} from '../features/dashboard/activity';
import type { ActivityDay } from '../types';

/**
 * The dashboard's arithmetic (Phase 3).
 *
 * All of it is off-by-one territory that looks right on screen: a streak that counts the gap, a
 * calendar column that starts on the wrong weekday, a date that shifts a day when the reader is
 * west of UTC. None of those show up in a screenshot, so they are pinned here instead.
 */

function day(date: string, calls = 0, emails = 0, research = 0): ActivityDay {
  return { date, calls, emails, research };
}

describe('day arithmetic is timezone-free', () => {
  it('round-trips a date through the day number', () => {
    for (const date of ['2026-01-01', '2028-02-29', '2026-08-22', '2025-12-31']) {
      expect(dayString(dayNumber(date)), date).toBe(date);
    }
  });

  it('counts one day between consecutive dates, month and year boundaries included', () => {
    expect(dayNumber('2026-08-23') - dayNumber('2026-08-22')).toBe(1);
    expect(dayNumber('2026-09-01') - dayNumber('2026-08-31')).toBe(1);
    expect(dayNumber('2027-01-01') - dayNumber('2026-12-31')).toBe(1);
  });

  it('reads the local calendar day, not the UTC one', () => {
    // The bug this guards: `new Date('2026-08-22').getDate()` is the 21st anywhere west of UTC.
    // `todayString` is built from the local getters, so a reader in Los Angeles at 6pm on the 22nd
    // gets the 22nd, not the 23rd that `toISOString()` would hand back.
    const evening = new Date(2026, 7, 22, 18, 30);
    expect(todayString(evening)).toBe('2026-08-22');
  });
});

describe('lastDay', () => {
  const now = new Date(2026, 7, 22, 12);

  it('is today when the data stops earlier', () => {
    expect(lastDay([day('2026-08-10', 1)], now)).toBe('2026-08-22');
  });

  it('is the newest row when the server is already on the next day', () => {
    // The two calendars can genuinely disagree: the counts are grouped in the database's timezone
    // and the grid is rendered in the reader's. Taking the later of the two is what stops a day the
    // server counted from falling off the end of the grid entirely.
    expect(lastDay([day('2026-08-23', 1)], now)).toBe('2026-08-23');
  });

  it('is today when there is no data at all', () => {
    expect(lastDay([], now)).toBe('2026-08-22');
  });
});

describe('inRange', () => {
  const days = [day('2026-08-01', 1), day('2026-08-16', 1), day('2026-08-20', 1), day('2026-08-22', 1)];

  it('keeps everything for "all"', () => {
    expect(inRange(days, 'all', '2026-08-22')).toHaveLength(4);
  });

  it('counts the window inclusively — 7d is the end day and the six before it', () => {
    // The 16th is the *first* day of a seven-day window ending on the 22nd, so it is in. Stated as
    // dates rather than as a span, because "last 7 days" is exactly the phrase people implement as
    // eight days or as six.
    expect(inRange(days, '7d', '2026-08-22').map((d) => d.date)).toEqual([
      '2026-08-16',
      '2026-08-20',
      '2026-08-22',
    ]);
    expect(inRange(days, '30d', '2026-08-22').map((d) => d.date)).toEqual([
      '2026-08-01',
      '2026-08-16',
      '2026-08-20',
      '2026-08-22',
    ]);
  });

  it('drops the day that falls one outside the window', () => {
    const sixteenth = [day('2026-08-16', 1)];
    expect(inRange(sixteenth, '7d', '2026-08-22')).toHaveLength(1);
    expect(inRange(sixteenth, '7d', '2026-08-23')).toHaveLength(0);
    // And the 30-day window, for the same boundary at the other size.
    expect(inRange([day('2026-07-24', 1)], '30d', '2026-08-22')).toHaveLength(1);
    expect(inRange([day('2026-07-23', 1)], '30d', '2026-08-22')).toHaveLength(0);
  });

  it('never reaches past the end day into the future', () => {
    expect(inRange([day('2026-08-25', 1)], '7d', '2026-08-22')).toHaveLength(0);
    expect(inRange([day('2026-08-25', 1)], 'all', '2026-08-22')).toHaveLength(1);
  });
});

describe('summarize', () => {
  it('adds each type up separately', () => {
    const totals = summarize(
      [day('2026-08-20', 2, 3, 1), day('2026-08-21', 1, 0, 4)],
      'all',
      '2026-08-22',
    );
    expect(totals).toMatchObject({ calls: 3, emails: 3, research: 5, activeDays: 2 });
  });

  it('counts a streak that is still running today', () => {
    const days = [day('2026-08-20', 1), day('2026-08-21', 1), day('2026-08-22', 1)];
    expect(summarize(days, 'all', '2026-08-22').currentStreak).toBe(3);
  });

  it('keeps the streak alive on a day that has not started yet', () => {
    // Today is empty because it is 8am, not because the streak broke. Ending it here would be
    // technically defensible and would read as a bug to the person who worked yesterday.
    const days = [day('2026-08-20', 1), day('2026-08-21', 1)];
    expect(summarize(days, 'all', '2026-08-22').currentStreak).toBe(2);
  });

  it('breaks the streak once a whole day has been missed', () => {
    const days = [day('2026-08-19', 1), day('2026-08-20', 1)];
    expect(summarize(days, 'all', '2026-08-22').currentStreak).toBe(0);
  });

  it('finds the longest run anywhere in the history, not the most recent one', () => {
    const days = [
      day('2026-08-01', 1),
      day('2026-08-02', 1),
      day('2026-08-03', 1),
      day('2026-08-04', 1),
      day('2026-08-20', 1),
      day('2026-08-21', 1),
    ];
    const totals = summarize(days, 'all', '2026-08-22');
    expect(totals.longestStreak).toBe(4);
    expect(totals.currentStreak).toBe(2);
  });

  it('scopes the streak to the selected window like every other tile', () => {
    const days = [
      day('2026-08-01', 1),
      day('2026-08-02', 1),
      day('2026-08-03', 1),
      day('2026-08-04', 1),
      day('2026-08-21', 1),
      day('2026-08-22', 1),
    ];
    // A "longest streak" that quietly ignored the 7-day filter while the numbers beside it honoured
    // it would be answering a different question in the same row.
    expect(summarize(days, '7d', '2026-08-22').longestStreak).toBe(2);
  });

  it('reports zeroes rather than throwing on an empty history', () => {
    expect(summarize([], 'all', '2026-08-22')).toEqual({
      calls: 0,
      emails: 0,
      research: 0,
      activeDays: 0,
      currentStreak: 0,
      longestStreak: 0,
    });
  });
});

describe('intensity banding', () => {
  it('gives a uniformly quiet history one visible level, not four meaningless ones', () => {
    const days = Array.from({ length: 40 }, (_, i) => day(dayString(dayNumber('2026-01-01') + i), 1));
    const cuts = thresholds(days);
    expect(cuts[0]).toBeGreaterThanOrEqual(2);
    expect(levelFor(1, cuts)).toBe(1);
  });

  it('keeps the cut-points strictly increasing so no band is unreachable', () => {
    const days = [day('2026-01-01', 1), day('2026-01-02', 1), day('2026-01-03', 40)];
    const [first, second, third] = thresholds(days);
    expect(first).toBeLessThan(second);
    expect(second).toBeLessThan(third);
  });

  it('does not let one outlier flatten the rest of the grid', () => {
    // The failure mode a plain `total / max * 4` scale has: a single 40-activity day pushes a year
    // of ones and twos into the palest step and the calendar reads as empty.
    const days = [
      ...Array.from({ length: 20 }, (_, i) => day(dayString(dayNumber('2026-01-01') + i), 1)),
      ...Array.from({ length: 20 }, (_, i) => day(dayString(dayNumber('2026-02-01') + i), 6)),
      day('2026-03-15', 40),
    ];
    const cuts = thresholds(days);
    expect(levelFor(6, cuts)).toBeGreaterThan(levelFor(1, cuts));
    expect(levelFor(40, cuts)).toBe(4);
  });

  it('reports level 0 for a day with nothing in it', () => {
    expect(levelFor(0, [2, 3, 4])).toBe(0);
  });
});

describe('buildCalendar', () => {
  const calendar = buildCalendar([day('2026-08-22', 3, 1, 0)], '2026-08-22');

  it('is a whole number of 7-day columns', () => {
    expect(calendar.weeks).toHaveLength(CALENDAR_DAYS / 7);
    expect(calendar.weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('starts every column on a Sunday', () => {
    for (const week of calendar.weeks) {
      expect(new Date(`${week[0].date}T00:00:00Z`).getUTCDay()).toBe(0);
    }
  });

  it('contains the end day, and never leaves it in a partial column', () => {
    const flat = calendar.weeks.flat();
    const found = flat.find((cell) => cell.date === '2026-08-22');
    expect(found?.day).toMatchObject({ calls: 3, emails: 1 });
    expect(flat[flat.length - 1].date >= '2026-08-22').toBe(true);
  });

  it('emits no duplicate dates and no gaps', () => {
    const flat = calendar.weeks.flat();
    const dates = flat.map((cell) => cell.date);
    expect(new Set(dates).size).toBe(dates.length);
    for (let i = 1; i < dates.length; i += 1) {
      expect(dayNumber(dates[i]) - dayNumber(dates[i - 1])).toBe(1);
    }
  });

  it('labels each month at the column where it first appears', () => {
    const columns = calendar.months.map((entry) => entry.column);
    expect(columns).toEqual([...columns].sort((a, b) => a - b));
    expect(new Set(columns).size).toBe(columns.length);
    // 371 days spans thirteen month-starts at most, and every label has to be inside the grid.
    expect(calendar.months.length).toBeLessThanOrEqual(13);
    expect(calendar.months.every((entry) => entry.column < calendar.weeks.length)).toBe(true);
  });

  it('marks a day the user never worked as empty rather than as zero-intensity activity', () => {
    const flat = calendar.weeks.flat();
    const quiet = flat.find((cell) => cell.date === '2026-08-21');
    expect(quiet?.day).toBeNull();
    expect(quiet?.level).toBe(0);
  });
});
