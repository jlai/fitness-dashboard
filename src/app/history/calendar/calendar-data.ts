import dayjs, { Dayjs } from "dayjs";

import type { CivilDateTime } from "@generated/orval/fetch/google-health-api/models";

import type { ExerciseDataPoint } from "@/api/exercise/helpers";
import type { SleepDataPoint } from "@/api/sleep/helpers";

// Match the civil dates used by the API's calendar-range filters, including
// sessions recorded in a different timezone from the browser.
export function calendarTime(civil?: CivilDateTime, physical?: string) {
  const date = civil?.date;
  if (date?.year && date.month && date.day) {
    const time = civil?.time;
    return dayjs(
      new Date(
        date.year,
        date.month - 1,
        date.day,
        time?.hours ?? 0,
        time?.minutes ?? 0,
        time?.seconds ?? 0,
      ),
    );
  }
  return dayjs(physical ?? "");
}

export function calendarDays(date: Dayjs, view: "week" | "month" = "month") {
  const first = date.startOf(view).startOf("week");
  const last = date.endOf(view).endOf("week");
  return Array.from({ length: last.diff(first, "day") + 1 }, (_, i) =>
    first.add(i, "day"),
  );
}

export function groupCalendarEntries<T>(
  entries: T[],
  getTime: (entry: T) => Dayjs,
  getOrderTime?: (entry: T) => Dayjs,
) {
  const grouped = new Map<string, T[]>();
  const timedEntries = entries
    .map((entry) => ({ entry, time: getTime(entry) }))
    .filter(({ time }) => time.isValid())
    .map(({ entry, time }) => {
      const orderTime = getOrderTime?.(entry);
      return {
        entry,
        time,
        order: (orderTime?.isValid() ? orderTime : time).valueOf(),
      };
    })
    .sort((a, b) => a.order - b.order);
  for (const { entry, time } of timedEntries) {
    const key = time.format("YYYY-MM-DD");
    const group = grouped.get(key) ?? [];
    group.push(entry);
    grouped.set(key, group);
  }
  return grouped;
}

export type CalendarEvent =
  | { type: "sleep"; entry: SleepDataPoint }
  | { type: "activity"; entry: ExerciseDataPoint };

export function sleepStart(entry: SleepDataPoint) {
  const interval = entry.sleep.interval;
  return calendarTime(interval?.civilStartTime, interval?.startTime);
}

export function sleepEnd(entry: SleepDataPoint) {
  const interval = entry.sleep.interval;
  return calendarTime(interval?.civilEndTime, interval?.endTime);
}

export function activityStart(entry: ExerciseDataPoint) {
  const interval = entry.exercise.interval;
  return calendarTime(interval?.civilStartTime, interval?.startTime);
}

export function groupCalendarEvents(
  sleeps: SleepDataPoint[],
  activities: ExerciseDataPoint[],
) {
  const events: CalendarEvent[] = [
    ...sleeps.map((entry) => ({ type: "sleep" as const, entry })),
    ...activities.map((entry) => ({ type: "activity" as const, entry })),
  ];
  return groupCalendarEntries(
    events,
    (event) =>
      event.type === "sleep"
        ? sleepEnd(event.entry)
        : activityStart(event.entry),
    (event) =>
      event.type === "sleep"
        ? sleepStart(event.entry)
        : activityStart(event.entry),
  );
}
