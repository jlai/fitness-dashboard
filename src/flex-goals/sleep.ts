import type {
  CivilDateTime,
  Sleep,
} from "@generated/orval/fetch/google-health-api/models";
import { getSleepMinutesAsleep, isMainSleep } from "@/api/sleep/helpers";
import { DateFormats } from "@/utils/date-formats";
import type { FlexGoal } from "./types";

export const DEFAULT_SLEEP_WINDOW: [number, number] = [300, 720];
const EVENING_MINUTES = 18 * 60;
const DAY_MINUTES = 24 * 60;

export function formatSleepWindowMinute(offset: number) {
  const minutes = (EVENING_MINUTES + offset) % DAY_MINUTES;
  return DateFormats.formatTimeOfDay(minutes);
}

// Represent wall-clock fields on a UTC calendar to compare local dates across midnight.
function civilMillis(
  civil?: CivilDateTime,
  timestamp?: string,
  offset?: string,
) {
  const date = civil?.date;
  if (date?.year && date.month && date.day) {
    const time = civil?.time;
    return Date.UTC(
      date.year,
      date.month - 1,
      date.day,
      time?.hours ?? 0,
      time?.minutes ?? 0,
      time?.seconds ?? 0,
      (time?.nanos ?? 0) / 1e6,
    );
  }
  if (!timestamp) return NaN;
  const physical = new Date(timestamp);
  const seconds = offset
    ? Number(offset.replace(/s$/, ""))
    : -physical.getTimezoneOffset() * 60;
  return physical.getTime() + seconds * 1000;
}

export function sleepDailyValues(
  logs: Sleep[],
  goal: Pick<FlexGoal, "minSleepHours" | "sleepWindow">,
) {
  const counts = new Map<string, number>();
  for (const sleep of logs) {
    if (!isMainSleep(sleep)) continue;
    if (
      goal.minSleepHours !== undefined &&
      !(getSleepMinutesAsleep(sleep) >= goal.minSleepHours * 60)
    )
      continue;
    const interval = sleep.interval;
    const end = civilMillis(
      interval?.civilEndTime,
      interval?.endTime,
      interval?.endUtcOffset,
    );
    if (!Number.isFinite(end)) continue;
    if (goal.sleepWindow) {
      const start = civilMillis(
        interval?.civilStartTime,
        interval?.startTime,
        interval?.startUtcOffset,
      );
      if (!Number.isFinite(start)) continue;
      const [bedtime, wakeTime] = goal.sleepWindow;
      // For a bedtime outside the original 6 PM sleep day, align the log
      // with the calendar day that contains the selected bedtime.
      const startMinutes = start / 60_000;
      const anchor =
        bedtime < 0 || bedtime > DAY_MINUTES
          ? (Math.floor(startMinutes / DAY_MINUTES) -
              Math.floor((EVENING_MINUTES + bedtime) / DAY_MINUTES)) *
              DAY_MINUTES +
            EVENING_MINUTES
          : Math.floor((startMinutes - EVENING_MINUTES) / DAY_MINUTES) *
              DAY_MINUTES +
            EVENING_MINUTES;
      if (start / 60000 > anchor + bedtime || end / 60000 > anchor + wakeTime) {
        continue;
      }
    }
    const date = new Date(end).toISOString().slice(0, 10);
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }));
}
