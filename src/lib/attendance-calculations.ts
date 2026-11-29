import {
  addLocalDays,
  localMidnightUtc,
  weekStartUtc,
} from "@/lib/attendance";

export type AttendanceShiftInterval = {
  workerId: number;
  startedAt: Date;
  endedAt: Date | null;
};

export type AttendanceTotals = {
  completedMinutes: number;
  openShiftCount: number;
};

export function intervalsOverlap(
  firstStart: Date,
  firstEnd: Date | null,
  secondStart: Date,
  secondEnd: Date | null,
): boolean {
  return (
    (firstEnd === null || secondStart < firstEnd) &&
    (secondEnd === null || firstStart < secondEnd)
  );
}

export function calculateTotals(
  shifts: AttendanceShiftInterval[],
  rangeStart: Date,
  rangeEnd: Date,
  now = new Date(),
): AttendanceTotals {
  const completedByWorker = new Map<number, Array<{ start: Date; end: Date }>>();
  let openShiftCount = 0;
  const openRangeEnd = new Date(Math.min(rangeEnd.getTime(), now.getTime()));

  for (const shift of shifts) {
    if (!shift.endedAt) {
      if (
        rangeStart < openRangeEnd &&
        shift.startedAt < openRangeEnd
      ) {
        openShiftCount += 1;
      }
      continue;
    }

    const start = new Date(Math.max(shift.startedAt.getTime(), rangeStart.getTime()));
    const end = new Date(
      Math.min(shift.endedAt.getTime(), rangeEnd.getTime(), now.getTime()),
    );
    if (end <= start) continue;

    const workerIntervals = completedByWorker.get(shift.workerId) ?? [];
    workerIntervals.push({ start, end });
    completedByWorker.set(shift.workerId, workerIntervals);
  }

  let completedMilliseconds = 0;
  for (const intervals of completedByWorker.values()) {
    intervals.sort((first, second) => first.start.getTime() - second.start.getTime());
    let start = intervals[0].start;
    let end = intervals[0].end;

    for (const interval of intervals.slice(1)) {
      if (interval.start <= end) {
        if (interval.end > end) end = interval.end;
        continue;
      }
      completedMilliseconds += end.getTime() - start.getTime();
      start = interval.start;
      end = interval.end;
    }
    completedMilliseconds += end.getTime() - start.getTime();
  }

  const completedMinutes = Math.round(completedMilliseconds / 60_000);
  return { completedMinutes, openShiftCount };
}

export function calculateDailyTotals(
  shifts: AttendanceShiftInterval[],
  date: Date,
  now = new Date(),
): AttendanceTotals {
  const start = localMidnightUtc(date);
  return calculateTotals(shifts, start, addLocalDays(start, 1), now);
}

export function calculateWeeklyTotals(
  shifts: AttendanceShiftInterval[],
  date: Date,
  now = new Date(),
): AttendanceTotals {
  const start = weekStartUtc(date);
  return calculateTotals(shifts, start, addLocalDays(start, 7), now);
}
