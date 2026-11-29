"use client";

import dayjs from "dayjs";

import { useUnits } from "@/config/units";
import { DateFormats } from "@/utils/date-formats";
import { FRACTION_DIGITS_0, FRACTION_DIGITS_1 } from "@/utils/number-formats";

import { thresholdDirection } from "./engine";
import { toCanonicalGoal } from "./goal-units";
import { formatSleepWindowMinute } from "./sleep";
import { FLEX_GOAL_STATS, MIN_TIME_BASIS_LABELS } from "./stats";
import type { FlexGoal, FlexGoalStat } from "./types";

export interface GoalValueUnits {
  label: string;
  toDisplay: (canonical: number) => number;
  toCanonical: (display: number) => number;
  format: (canonical: number) => string;
}

export type UnitPreferences = ReturnType<typeof useUnits>;

const identity = (value: number) => value;

function buildUnits(
  label: string,
  toDisplay: (value: number) => number,
  toCanonical: (value: number) => number,
  formatter: Intl.NumberFormat,
): GoalValueUnits {
  return {
    label,
    toDisplay,
    toCanonical,
    format: (canonical) => `${formatter.format(toDisplay(canonical))} ${label}`,
  };
}

export const DAYS_UNITS: GoalValueUnits = buildUnits(
  "days",
  identity,
  identity,
  FRACTION_DIGITS_0,
);

/** Convert a stat's canonical values to and from the user's display units. */
export function getGoalValueUnits(
  stat: FlexGoalStat,
  units: UnitPreferences,
): GoalValueUnits {
  const config = FLEX_GOAL_STATS[stat];

  switch (config.unitKind) {
    case "count":
      return buildUnits(
        config.countUnit ?? "",
        identity,
        identity,
        FRACTION_DIGITS_0,
      );
    case "distance":
      return buildUnits(
        units.localizedKilometersName,
        units.localizedKilometers,
        units.canonicalKilometers,
        FRACTION_DIGITS_1,
      );
    case "water":
      return buildUnits(
        units.localizedWaterVolumeName,
        units.localizedWaterVolume,
        units.canonicalWaterVolume,
        FRACTION_DIGITS_0,
      );
    case "minutes":
      return buildUnits("min", identity, identity, FRACTION_DIGITS_0);
    case "kcal":
      return buildUnits("Cal", identity, identity, FRACTION_DIGITS_0);
  }
}

/** Units for a goal's min/target/stretch values. */
export function getGoalThresholdUnits(
  goal: Pick<FlexGoal, "stat" | "measure">,
  units: UnitPreferences,
) {
  return goal.measure === "days"
    ? DAYS_UNITS
    : getGoalValueUnits(goal.stat, units);
}

export function useGoalValueUnits(stat: FlexGoalStat) {
  return getGoalValueUnits(stat, useUnits());
}

export function useGoalThresholdUnits(
  goal: Pick<FlexGoal, "stat" | "measure">,
) {
  return getGoalThresholdUnits(goal, useUnits());
}

export const FLEX_GOAL_PERIOD_LABELS = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  timed: "Timed",
};

/** Deadline for display, e.g. "Nov 28" */
export function formatGoalDate(date: string | undefined) {
  return date ? DateFormats.formatShortDate(dayjs(date)) : "";
}

function capitalize(text: string) {
  return `${text[0].toUpperCase()}${text.slice(1)}`;
}

/** Human-readable description and thresholds, e.g. "Daily steps, at least 10,000 steps". */
export function describeFlexGoal(storedGoal: FlexGoal, units: UnitPreferences) {
  // Values are stored in the unit they were entered in; show the preferred one
  const goal = toCanonicalGoal(storedGoal);
  const statUnits = getGoalValueUnits(goal.stat, units);
  const thresholdUnits = getGoalThresholdUnits(goal, units);
  const comparison =
    thresholdDirection(goal) === "atLeast" ? "at least" : "at most";

  let statLabel = FLEX_GOAL_STATS[goal.stat].label.toLowerCase();
  if (goal.stat === "exercises" && goal.minWorkoutMinutes) {
    const basis = goal.minWorkoutBasis;
    statLabel +=
      basis && basis !== "duration"
        ? ` (${goal.minWorkoutMinutes}+ min in ${MIN_TIME_BASIS_LABELS[basis].toLowerCase()})`
        : ` (${goal.minWorkoutMinutes}+ min)`;
  }

  if (goal.stat === "sleep-logs") {
    const criteria = [
      goal.minSleepHours !== undefined && `${goal.minSleepHours}+ hours asleep`,
      goal.sleepWindow &&
        `bed by ${formatSleepWindowMinute(goal.sleepWindow[0])}, wake by ${formatSleepWindowMinute(goal.sleepWindow[1])}`,
    ].filter(Boolean);
    if (criteria.length) statLabel += ` (${criteria.join(", ")})`;
  }

  const isTimed = goal.period === "timed";
  const prefix = isTimed ? "" : `${FLEX_GOAL_PERIOD_LABELS[goal.period]} `;
  const deadline = isTimed ? ` by ${formatGoalDate(goal.endDate)}` : "";
  const target = thresholdUnits.format(goal.target);

  let description: string;
  switch (goal.measure) {
    case "total":
      description = capitalize(
        `${prefix}${statLabel}, ${comparison} ${target}${deadline}`,
      );
      break;
    case "average":
      description = capitalize(
        `${prefix}average ${statLabel} per day, ${comparison} ${target}${deadline}`,
      );
      break;
    case "days": {
      const per = isTimed
        ? deadline
        : goal.period === "weekly"
          ? " per week"
          : " per month";
      description = capitalize(
        `${statLabel} ${
          goal.direction === "atLeast" ? "at least" : "at most"
        } ${statUnits.format(goal.dailyTarget ?? 0)} on ${target}${per}`,
      );
      break;
    }
  }

  const thresholds = [
    goal.minimum !== undefined &&
      `Minimum ${thresholdUnits.format(goal.minimum)}`,
    `Target ${target}`,
    goal.stretch !== undefined &&
      `Stretch ${thresholdUnits.format(goal.stretch)}`,
    isTimed &&
      `${formatGoalDate(goal.startDate)} – ${formatGoalDate(goal.endDate)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return { description, thresholds };
}

/** Label for goal pickers: the goal's name, or its description. */
export function flexGoalLabel(goal: FlexGoal, units: UnitPreferences) {
  return goal.name ?? describeFlexGoal(goal, units).description;
}
