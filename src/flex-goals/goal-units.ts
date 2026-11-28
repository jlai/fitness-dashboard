import { SettingsDistanceUnit, SettingsWaterUnit } from "@/api/user";
import { CUP_PER_ML, FLUID_OZ_PER_ML, MILES_PER_KM } from "@/config/units";

import { FLEX_GOAL_STATS } from "./stats";
import type { FlexGoal, FlexGoalStat, FlexGoalUnit } from "./types";

/**
 * Goals store their values in the unit the user entered them in, so editing
 * and displaying them in the same unit never converts. Values are converted
 * to canonical units (km, mL, minutes) only when compared against data.
 */
const UNITS_PER_CANONICAL: Record<FlexGoalUnit, number> = {
  km: 1,
  mi: MILES_PER_KM,
  ml: 1,
  "fl-oz": FLUID_OZ_PER_ML,
  cup: CUP_PER_ML,
};

/** Units that preferences can select, as the pieces `useUnits()` exposes. */
interface UnitPreferencesLike {
  distanceUnit: unknown;
  waterUnit: unknown;
}

function factor(unit: FlexGoalUnit | undefined) {
  return unit ? UNITS_PER_CANONICAL[unit] : 1;
}

/** Convert between goal units; undefined is the stat's canonical unit. */
export function convertGoalValue(
  value: number,
  from: FlexGoalUnit | undefined,
  to: FlexGoalUnit | undefined,
) {
  return from === to ? value : (value / factor(from)) * factor(to);
}

/** The unit new goals for `stat` are stored in, given the user's preferences. */
export function preferredGoalUnit(
  stat: FlexGoalStat,
  units: UnitPreferencesLike,
): FlexGoalUnit | undefined {
  switch (FLEX_GOAL_STATS[stat].unitKind) {
    case "distance":
      return units.distanceUnit === SettingsDistanceUnit.DISTANCE_UNIT_MILES
        ? "mi"
        : "km";
    case "water":
      if (units.waterUnit === SettingsWaterUnit.WATER_UNIT_FL_OZ) {
        return "fl-oz";
      }
      return units.waterUnit === SettingsWaterUnit.WATER_UNIT_CUP
        ? "cup"
        : "ml";
    default:
      return undefined;
  }
}

/**
 * The goal with its values in canonical units, for comparing against data.
 * "days" goals only have a daily target in the stat's unit; their other
 * values are day counts.
 */
export function toCanonicalGoal(goal: FlexGoal): FlexGoal {
  const { unit, ...rest } = goal;
  if (!unit) {
    return goal;
  }

  const canonical = (value: number | undefined) =>
    value === undefined ? undefined : convertGoalValue(value, unit, undefined);

  if (goal.measure === "days") {
    return { ...rest, dailyTarget: canonical(goal.dailyTarget) };
  }

  return {
    ...rest,
    minimum: canonical(goal.minimum),
    target: canonical(goal.target)!,
    stretch: canonical(goal.stretch),
  };
}
