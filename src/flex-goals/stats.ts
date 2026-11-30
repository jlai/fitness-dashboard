import dayjs from "dayjs";

import type { TimeInHeartRateZones } from "@generated/orval/fetch/google-health-api/models";

import { formatAsDate } from "@/api/datetime";
import {
  getExerciseDurationMillis,
  getExerciseFromDataPoint,
  getExerciseStartTime,
  parseDurationMillis,
  type ExerciseDataPoint,
} from "@/api/exercise/helpers";
import type {
  ActiveZoneMinutesTimeSeriesValue,
  TimeSeriesEntry,
  TimeSeriesResource,
} from "@/api/times-series";

import {
  ACTIVITY_AND_FITNESS_READONLY,
  NUTRITION_READONLY,
  SLEEP_READONLY,
  type GoogleHealthScope,
} from "@/config/google-health-scopes";

import type { DailyStatValue } from "./engine";
import type {
  FlexGoalDirection,
  FlexGoalMinTimeBasis,
  FlexGoalStat,
} from "./types";

/**
 * Canonical unit of a stat; display units come from the user's settings.
 */
export type GoalUnitKind = "count" | "distance" | "water" | "minutes" | "kcal";

export interface FlexGoalStatConfig {
  label: string;
  /** Label for the "total" measure; defaults to "Total <label>" */
  totalLabel?: string;
  /** Daily time series to read; undefined for stats from logged workouts */
  resource?: TimeSeriesResource;
  requiredScopes: GoogleHealthScope[];
  unitKind: GoalUnitKind;
  /** Count label for "count" stats, e.g. "steps" */
  countUnit?: string;
  defaultDirection: FlexGoalDirection;
  toNumber: (value: unknown) => number;
}

const numeric = (value: unknown) => Number(value ?? 0);

export const FLEX_GOAL_STATS: Record<FlexGoalStat, FlexGoalStatConfig> = {
  steps: {
    label: "Steps",
    resource: "steps",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "count",
    countUnit: "steps",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  distance: {
    label: "Distance",
    resource: "distance",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "distance",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  floors: {
    label: "Floors",
    resource: "floors",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "count",
    countUnit: "floors",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  "calories-out": {
    label: "Calories burned",
    resource: "calories",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "kcal",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  "active-calories-burned": {
    label: "Active calories burned",
    resource: "active-calories",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "kcal",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  "calories-in": {
    label: "Calories consumed",
    resource: "calories-in",
    requiredScopes: [NUTRITION_READONLY],
    unitKind: "kcal",
    defaultDirection: "atMost",
    toNumber: numeric,
  },
  "active-zone-minutes": {
    label: "Active zone minutes",
    resource: "active-zone-minutes",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "minutes",
    defaultDirection: "atLeast",
    toNumber: (value) =>
      (value as ActiveZoneMinutesTimeSeriesValue | undefined)
        ?.activeZoneMinutes ?? 0,
  },
  water: {
    label: "Water",
    resource: "water",
    requiredScopes: [NUTRITION_READONLY],
    unitKind: "water",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  "sleep-logs": {
    label: "Sleep logs",
    totalLabel: "Qualifying sleep logs",
    requiredScopes: [SLEEP_READONLY],
    unitKind: "count",
    countUnit: "logs",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  exercises: {
    label: "Activities logged",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "count",
    countUnit: "activities",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
  "exercise-minutes": {
    label: "Exercise minutes from activities",
    requiredScopes: [ACTIVITY_AND_FITNESS_READONLY],
    unitKind: "minutes",
    defaultDirection: "atLeast",
    toNumber: numeric,
  },
};

/**
 * Stats where a weekly, monthly or timed total isn't offered: it's a daily
 * average or the days hitting a daily target instead.
 */
const PER_DAY_ONLY_STATS: FlexGoalStat[] = [
  "calories-out",
  "active-calories-burned",
  "calories-in",
  "water",
];

/**
 * Stats that only exist for built-in goals mirroring the basic goals, and
 * aren't offered when creating a Flex Goal.
 */
export function isBuiltInOnlyStat(stat: FlexGoalStat) {
  return stat === "calories-out";
}

export function isPerDayOnlyStat(stat: FlexGoalStat) {
  return PER_DAY_ONLY_STATS.includes(stat);
}

/** Workouts are only counted as a total over longer periods. */
export function isTotalOnlyStat(stat: FlexGoalStat) {
  return stat === "exercises" || stat === "sleep-logs";
}

/** Only calorie goals can be "at most"; everything else is "at least". */
export function canChooseDirection(stat: FlexGoalStat) {
  return (
    stat === "calories-in" ||
    stat === "calories-out" ||
    stat === "active-calories-burned"
  );
}

export function isWorkoutStat(stat: FlexGoalStat) {
  return stat === "exercises" || stat === "exercise-minutes";
}

export const MIN_TIME_BASIS_LABELS: Record<FlexGoalMinTimeBasis, string> = {
  duration: "Duration",
  lightTime: "Light HR zone or higher",
  moderateTime: "Moderate HR zone or higher",
  vigorousTime: "Vigorous HR zone or higher",
  peakTime: "Peak HR zone",
};

/** Minutes in a heart rate zone or above, e.g. lightTime includes the rest. */
export type ZoneMinutes = Record<
  Exclude<FlexGoalMinTimeBasis, "duration">,
  number
>;

/** A logged activity: the day it started (YYYY-MM-DD) and its length. */
export interface WorkoutSummary {
  date: string;
  minutes: number;
  /** Undefined when the activity has no heart rate zone information */
  zoneMinutes?: ZoneMinutes;
}

/**
 * Cumulative minutes per heart rate zone: each zone includes the time in all
 * higher zones. Undefined if no zone durations were recorded.
 */
export function cumulativeZoneMinutes(
  durations?: TimeInHeartRateZones,
): ZoneMinutes | undefined {
  if (
    !durations ||
    !(
      durations.lightTime ||
      durations.moderateTime ||
      durations.vigorousTime ||
      durations.peakTime
    )
  ) {
    return undefined;
  }

  const minutes = (duration?: string) => parseDurationMillis(duration) / 60_000;
  const peakTime = minutes(durations.peakTime);
  const vigorousTime = peakTime + minutes(durations.vigorousTime);
  const moderateTime = vigorousTime + minutes(durations.moderateTime);
  const lightTime = moderateTime + minutes(durations.lightTime);

  return { lightTime, moderateTime, vigorousTime, peakTime };
}

export function summarizeExercise(
  dataPoint: ExerciseDataPoint,
): WorkoutSummary {
  const exercise = getExerciseFromDataPoint(dataPoint);
  const civilDate = exercise.interval?.civilStartTime?.date;
  const date =
    civilDate?.year && civilDate.month && civilDate.day
      ? formatAsDate(
          dayjs(new Date(civilDate.year, civilDate.month - 1, civilDate.day)),
        )
      : formatAsDate(dayjs(getExerciseStartTime(exercise)));

  return {
    date,
    minutes: getExerciseDurationMillis(exercise) / 60_000,
    zoneMinutes: cumulativeZoneMinutes(
      exercise.metricsSummary?.heartRateZoneDurations,
    ),
  };
}

/**
 * Daily values for activity stats: the number of activities meeting the
 * minimum, or total activity minutes. With a heart rate zone `basis`,
 * activities without zone information don't count.
 */
export function workoutDailyValues(
  stat: FlexGoalStat,
  workouts: WorkoutSummary[],
  minMinutes = 0,
  basis: FlexGoalMinTimeBasis = "duration",
): DailyStatValue[] {
  const byDate = new Map<string, number>();
  for (const workout of workouts) {
    if (stat === "exercises") {
      const qualifying =
        basis === "duration" ? workout.minutes : workout.zoneMinutes?.[basis];
      if (qualifying === undefined || qualifying < minMinutes) {
        continue;
      }
    }
    const add = stat === "exercises" ? 1 : workout.minutes;
    byDate.set(workout.date, (byDate.get(workout.date) ?? 0) + add);
  }

  return [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function toDailyStatValues(
  stat: FlexGoalStat,
  entries: Array<TimeSeriesEntry<unknown>> | undefined,
): DailyStatValue[] {
  const { toNumber } = FLEX_GOAL_STATS[stat];
  return (entries ?? []).map((entry) => ({
    date: entry.dateTime,
    value: toNumber(entry.value),
  }));
}
