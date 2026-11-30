/**
 * Flex goals: user-defined daily, weekly and monthly goals.
 * Values are stored in canonical units (km, ml, minutes, kcal).
 */

export const FLEX_GOAL_STAT_IDS = [
  "steps",
  "distance",
  "floors",
  "calories-out",
  "active-calories-burned",
  "calories-in",
  "active-zone-minutes",
  "water",
  "sleep-logs",
  "exercises",
  "exercise-minutes",
] as const;

export type FlexGoalStat = (typeof FLEX_GOAL_STAT_IDS)[number];

/**
 * What the Activities stat's minimum applies to: the activity's duration, or
 * time in a heart rate zone or above (lightTime includes moderate, vigorous
 * and peak time).
 */
export const FLEX_GOAL_MIN_TIME_BASES = [
  "duration",
  "lightTime",
  "moderateTime",
  "vigorousTime",
  "peakTime",
] as const;

export type FlexGoalMinTimeBasis = (typeof FLEX_GOAL_MIN_TIME_BASES)[number];

/** "timed" goals run from a start date until a deadline. */
export const FLEX_GOAL_PERIODS = [
  "daily",
  "weekly",
  "monthly",
  "timed",
] as const;

export type FlexGoalPeriod = (typeof FLEX_GOAL_PERIODS)[number];

/**
 * - total: sum over the period (for daily goals, the day's value)
 * - average: daily average over days with data in the period
 * - days: number of days in the period where the daily target was hit
 */
export const FLEX_GOAL_MEASURES = ["total", "average", "days"] as const;

export type FlexGoalMeasure = (typeof FLEX_GOAL_MEASURES)[number];

/** atLeast: higher is better (steps). atMost: lower is better (calories in). */
export const FLEX_GOAL_DIRECTIONS = ["atLeast", "atMost"] as const;

export type FlexGoalDirection = (typeof FLEX_GOAL_DIRECTIONS)[number];

/**
 * Unit a goal's values are stored in. Absent means the stat's canonical unit
 * (km, mL, minutes, or a plain count).
 */
export const FLEX_GOAL_UNITS = ["km", "mi", "ml", "fl-oz", "cup"] as const;
export type FlexGoalUnit = (typeof FLEX_GOAL_UNITS)[number];

// Offsets from 6 PM spanning midnight on day one through midnight after day two.
export const SLEEP_WINDOW_MIN = -18 * 60;
export const SLEEP_WINDOW_MAX = 30 * 60;

export interface FlexGoal {
  id: string;
  name?: string;
  stat: FlexGoalStat;
  period: FlexGoalPeriod;
  measure: FlexGoalMeasure;
  /**
   * How values compare to targets. For the "days" measure this applies to
   * the daily target; more days met is always better.
   */
  direction: FlexGoalDirection;
  /** Per-day value to hit, for the "days" measure */
  dailyTarget?: number;
  /** Unit of dailyTarget, minimum, target and stretch (see FlexGoalUnit) */
  unit?: FlexGoalUnit;
  minimum?: number;
  target: number;
  stretch?: number;
  /** Timed goals: first day counted (YYYY-MM-DD) */
  startDate?: string;
  /** Timed goals: deadline, the last day counted (YYYY-MM-DD) */
  endDate?: string;
  /** Activities stat: only count activities with at least this many minutes */
  minWorkoutMinutes?: number;
  /** What minWorkoutMinutes measures; defaults to the activity's duration */
  minWorkoutBasis?: FlexGoalMinTimeBasis;
  minSleepHours?: number;
  /** Inclusive cutoff times in minutes relative to 6 PM on day one. */
  sleepWindow?: [number, number];
  /** Timed goals: recorded when the goal is first seen completed or failed */
  resolution?: FlexGoalResolution;
  /** ISO timestamp of when the goal was created; absent on older goals */
  createdAt?: string;
  /** ISO timestamp of the last user edit; absent on older goals */
  updatedAt?: string;
}

export interface FlexGoalResolution {
  status: "completed" | "failed";
  level: FlexGoalLevel;
  /** Final value, so finished goals don't need to fetch data */
  value: number;
  /** ISO timestamp */
  resolvedAt: string;
  /** ISO timestamp of when the result was first shown on the dashboard */
  seenAt?: string;
}

export type FlexGoalTimedStatus =
  "upcoming" | "active" | "completed" | "failed";

export type FlexGoalsData = {
  flexGoals: FlexGoal[];
};

/** Highest threshold reached, from worst to best. */
export type FlexGoalLevel = "none" | "minimum" | "target" | "stretch";
