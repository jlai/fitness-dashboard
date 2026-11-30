import dayjs, { Dayjs } from "dayjs";

import { toCanonicalGoal } from "./goal-units";
import {
  canChooseDirection,
  isPerDayOnlyStat,
  isTotalOnlyStat,
  isWorkoutStat,
} from "./stats";
import { FLEX_GOAL_PERIODS } from "./types";
import type {
  FlexGoal,
  FlexGoalDirection,
  FlexGoalLevel,
  FlexGoalMeasure,
  FlexGoalPeriod,
  FlexGoalStat,
  FlexGoalTimedStatus,
} from "./types";

const DATE_FORMAT = "YYYY-MM-DD";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Longest allowed timed goal, in days */
export const MAX_TIMED_GOAL_DAYS = 180;

/** Activity log goals are limited to a month of data. */
export function maxTimedGoalDays(stat: FlexGoalStat) {
  return isWorkoutStat(stat) ? 31 : MAX_TIMED_GOAL_DAYS;
}

/** How long a finished timed goal stays visible before it's archived */
const ARCHIVE_AFTER_MS = 24 * 60 * 60 * 1000;

type GoalSchedule = Pick<FlexGoal, "period" | "startDate" | "endDate">;

/** A numeric stat value for one day (YYYY-MM-DD). */
export interface DailyStatValue {
  date: string;
  value: number;
}

export interface GoalPeriodRange {
  start: Dayjs;
  /** Inclusive */
  end: Dayjs;
}

export interface FlexGoalEvaluation {
  range: GoalPeriodRange;
  /** Total, daily average, or number of days the daily target was met */
  value: number;
  level: FlexGoalLevel;
  /** value / target, unclamped (for atMost goals, the share of the budget used) */
  ratio: number;
  /** Days in the period up to and including the evaluation day */
  daysElapsed: number;
  daysInPeriod: number;
}

/**
 * Period containing `day`. Weeks follow the dayjs locale's week start.
 * Timed goals always use their own start and end dates.
 */
export function getGoalPeriodRange(
  goal: GoalSchedule,
  day: Dayjs,
): GoalPeriodRange {
  switch (goal.period) {
    case "daily":
      return { start: day.startOf("day"), end: day.startOf("day") };
    case "weekly":
      return {
        start: day.startOf("week"),
        end: day.endOf("week").startOf("day"),
      };
    case "monthly":
      return {
        start: day.startOf("month"),
        end: day.endOf("month").startOf("day"),
      };
    case "timed": {
      const start = dayjs(goal.startDate ?? day).startOf("day");
      return { start, end: dayjs(goal.endDate ?? start).startOf("day") };
    }
  }
}

/**
 * Day to evaluate a goal at when viewing `day` on the dashboard.
 *
 * By default, weekly and monthly goals show the status at the end of the
 * period (or today, if it hasn't ended yet), and timed goals show their
 * current status. With `pointInTime`, only progress up to `day` counts. Daily
 * goals always use `day`.
 */
export function goalEvaluationDay(
  goal: GoalSchedule,
  day: Dayjs,
  today: Dayjs,
  pointInTime: boolean,
): Dayjs {
  if (goal.period === "daily") {
    return day;
  }

  const { end } = getGoalPeriodRange(goal, day);
  const current = end.isAfter(today, "day") ? today.startOf("day") : end;
  if (!pointInTime || !day.isBefore(current, "day")) {
    return goal.period === "timed" ? today.startOf("day") : current;
  }
  return day;
}

export function periodsForStat(stat: FlexGoalStat): readonly FlexGoalPeriod[] {
  return stat === "sleep-logs" ? ["weekly", "monthly"] : FLEX_GOAL_PERIODS;
}

export function measuresForPeriod(
  period: FlexGoalPeriod,
  stat?: FlexGoalStat,
): FlexGoalMeasure[] {
  if (period === "daily" || (stat && isTotalOnlyStat(stat))) {
    return ["total"];
  }
  if (stat && isPerDayOnlyStat(stat)) {
    return ["average", "days"];
  }
  return ["total", "average", "days"];
}

export function maxDaysInPeriod(goal: GoalSchedule) {
  switch (goal.period) {
    case "daily":
      return 1;
    case "weekly":
      return 7;
    case "monthly":
      return 31;
    case "timed": {
      const { start, end } = getGoalPeriodRange(goal, dayjs());
      return Math.max(1, end.diff(start, "day") + 1);
    }
  }
}

/**
 * Direction used for the min/target/stretch thresholds. Days met is always
 * "more is better", regardless of the daily direction.
 */
export function thresholdDirection(
  goal: Pick<FlexGoal, "measure" | "direction">,
): FlexGoalDirection {
  return goal.measure === "days" ? "atLeast" : goal.direction;
}

export function meetsThreshold(
  value: number,
  threshold: number,
  direction: FlexGoalDirection,
) {
  return direction === "atLeast" ? value >= threshold : value <= threshold;
}

/** Problems with a goal definition, or an empty list if it's valid. */
export function validateFlexGoal(goal: FlexGoal): string[] {
  const errors: string[] = [];
  const direction = thresholdDirection(goal);
  const isOrdered = (better: number, worse: number) =>
    direction === "atLeast" ? better >= worse : better <= worse;

  if (!periodsForStat(goal.stat).includes(goal.period)) {
    errors.push("Sleep log goals must be weekly or monthly");
  }

  if (!measuresForPeriod(goal.period, goal.stat).includes(goal.measure)) {
    errors.push(`${goal.period} goals can't use the ${goal.measure} measure`);
  }

  if (goal.direction !== "atLeast" && !canChooseDirection(goal.stat)) {
    errors.push("Only calorie goals can be an upper limit");
  }

  if (goal.sleepWindow && goal.sleepWindow[0] >= goal.sleepWindow[1]) {
    errors.push("Wake time must follow bed time");
  }

  const values = [
    goal.minSleepHours,
    goal.minimum,
    goal.target,
    goal.stretch,
    goal.dailyTarget,
  ];
  if (values.some((v) => v !== undefined && (!Number.isFinite(v) || v < 0))) {
    errors.push("Values must be zero or more");
  }

  if (goal.period === "timed") {
    errors.push(...validateTimedDates(goal));
  }

  if (
    goal.minWorkoutMinutes !== undefined &&
    (!Number.isFinite(goal.minWorkoutMinutes) || goal.minWorkoutMinutes < 0)
  ) {
    errors.push("Minimum workout length must be zero or more");
  }

  if (goal.measure === "days") {
    if (goal.dailyTarget === undefined) {
      errors.push("A daily target is required");
    }

    const maxDays = maxDaysInPeriod(goal);
    if ([goal.minimum, goal.target, goal.stretch].some((v) => v! > maxDays)) {
      errors.push(`Can't be more than ${maxDays} days`);
    }
  }

  if (goal.minimum !== undefined && !isOrdered(goal.target, goal.minimum)) {
    errors.push(
      direction === "atLeast"
        ? "Minimum can't be more than the target"
        : "Minimum can't be less than the target",
    );
  }

  if (goal.stretch !== undefined && !isOrdered(goal.stretch, goal.target)) {
    errors.push(
      direction === "atLeast"
        ? "Stretch goal can't be less than the target"
        : "Stretch goal can't be more than the target",
    );
  }

  return errors;
}

function validateTimedDates(
  goal: GoalSchedule & Pick<FlexGoal, "stat">,
): string[] {
  const { startDate, endDate } = goal;
  const isDate = (value: string | undefined): value is string =>
    value !== undefined && DATE_PATTERN.test(value) && dayjs(value).isValid();

  if (!isDate(startDate) || !isDate(endDate)) {
    return ["Timed goals need a start date and a deadline"];
  }

  const days = dayjs(endDate).diff(dayjs(startDate), "day") + 1;
  if (days < 1) {
    return ["The deadline can't be before the start date"];
  }
  const maxDays = maxTimedGoalDays(goal.stat);
  if (days > maxDays) {
    return [`Timed goals can't be longer than ${maxDays} days`];
  }
  return [];
}

function levelFor(
  value: number,
  goal: FlexGoal,
  direction: FlexGoalDirection,
): FlexGoalLevel {
  if (
    goal.stretch !== undefined &&
    meetsThreshold(value, goal.stretch, direction)
  )
    return "stretch";
  if (meetsThreshold(value, goal.target, direction)) return "target";
  if (
    goal.minimum !== undefined &&
    meetsThreshold(value, goal.minimum, direction)
  )
    return "minimum";
  return "none";
}

/**
 * Evaluate a goal for the period containing `day`, using values up to and
 * including `day` (for timed goals, up to the deadline at most).
 *
 * For "days" goals with an atMost daily target, `day` itself only counts
 * once it is over (`day` is before `today`), since the total can still go up.
 */
export function evaluateFlexGoal(
  storedGoal: FlexGoal,
  values: DailyStatValue[],
  day: Dayjs,
  today: Dayjs = dayjs(),
): FlexGoalEvaluation {
  // Data is in canonical units; convert the goal only for comparing
  const goal = toCanonicalGoal(storedGoal);
  const range = getGoalPeriodRange(goal, day);
  const asOf = day.isAfter(range.end, "day") ? range.end : day;
  const startDate = range.start.format(DATE_FORMAT);
  const asOfDate = asOf.format(DATE_FORMAT);
  const todayDate = today.format(DATE_FORMAT);

  const inPeriod = values.filter(
    (entry) =>
      entry.date >= startDate &&
      entry.date <= asOfDate &&
      Number.isFinite(entry.value),
  );

  let value: number;
  switch (goal.measure) {
    case "total":
      value = inPeriod.reduce((sum, entry) => sum + entry.value, 0);
      break;
    case "average":
      value =
        inPeriod.length > 0
          ? inPeriod.reduce((sum, entry) => sum + entry.value, 0) /
            inPeriod.length
          : 0;
      break;
    case "days": {
      const dailyTarget = goal.dailyTarget ?? 0;
      value = inPeriod.filter(
        (entry) =>
          (goal.direction === "atLeast" || entry.date < todayDate) &&
          meetsThreshold(entry.value, dailyTarget, goal.direction),
      ).length;
      break;
    }
  }

  const direction = thresholdDirection(goal);

  return {
    range,
    value,
    level: levelFor(value, goal, direction),
    ratio: goal.target > 0 ? value / goal.target : value > 0 ? Infinity : 1,
    daysElapsed: Math.max(0, asOf.diff(range.start, "day") + 1),
    daysInPeriod: range.end.diff(range.start, "day") + 1,
  };
}

/**
 * Progress toward the target from 0 to 1, for things like growing a plant.
 * For lower-is-better goals, 1 while within the target, shrinking as the
 * value goes over it.
 */
export function goalProgress(
  goal: Pick<FlexGoal, "measure" | "direction">,
  evaluation: Pick<FlexGoalEvaluation, "ratio">,
) {
  const { ratio } = evaluation;
  if (thresholdDirection(goal) === "atLeast") {
    return Math.min(1, Math.max(0, ratio));
  }

  return ratio <= 1 ? 1 : Math.max(0, 1 / ratio);
}

/**
 * Status of a timed goal. Higher-is-better goals complete as soon as the
 * target is reached; otherwise the result is decided after the deadline.
 * A recorded resolution always wins, so results don't change later.
 */
export function timedGoalStatus(
  storedGoal: FlexGoal,
  evaluation: Pick<FlexGoalEvaluation, "value" | "range"> | undefined,
  today: Dayjs = dayjs(),
): FlexGoalTimedStatus {
  const goal = toCanonicalGoal(storedGoal);
  if (goal.resolution) {
    return goal.resolution.status;
  }

  const range = evaluation?.range ?? getGoalPeriodRange(goal, today);
  if (today.isBefore(range.start, "day")) {
    return "upcoming";
  }

  if (!evaluation) {
    return "active";
  }

  const direction = thresholdDirection(goal);
  const met = meetsThreshold(evaluation.value, goal.target, direction);
  if (met && direction === "atLeast") {
    return "completed";
  }

  if (today.isAfter(range.end, "day")) {
    return met ? "completed" : "failed";
  }

  return "active";
}

/** Days left until the deadline, counting today (0 once it's passed). */
export function timedGoalDaysLeft(goal: GoalSchedule, today: Dayjs = dayjs()) {
  const { end } = getGoalPeriodRange(goal, today);
  return Math.max(0, end.diff(today.startOf("day"), "day") + 1);
}

/**
 * Finished timed goals move to the archive once they've been shown on the
 * dashboard and have been finished for at least a day.
 */
export function isFlexGoalArchived(goal: FlexGoal, now: Dayjs = dayjs()) {
  const resolution = goal.resolution;
  if (!resolution?.seenAt) {
    return false;
  }

  return now.diff(dayjs(resolution.resolvedAt)) >= ARCHIVE_AFTER_MS;
}
