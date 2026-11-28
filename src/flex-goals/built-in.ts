import {
  kilometersFromDistanceGoal,
  millilitersFromWaterGoal,
} from "@/config/units";
import type { ClientGoal, GoalMetric } from "@/storage/goals";

import { FLEX_GOAL_STATS } from "./stats";
import type { FlexGoal, FlexGoalStat } from "./types";

/**
 * Built-in Flex Goals mirror the basic goals (Settings > Goals). They are
 * derived on the fly, not stored, and are edited through the basic goals.
 */
const BUILT_IN_ID_PREFIX = "builtin-";

const METRIC_TO_STAT: Partial<Record<GoalMetric, FlexGoalStat>> = {
  steps: "steps",
  floors: "floors",
  distance: "distance",
  caloriesOut: "calories-out",
  activeZoneMinutes: "active-zone-minutes",
  waterVolume: "water",
};

/** Basic goals use the user's unit at the time; flex goals are canonical. */
function canonicalValue(goal: ClientGoal, stat: FlexGoalStat) {
  switch (stat) {
    case "distance":
      return kilometersFromDistanceGoal(goal.value, goal.unit);
    case "water":
      return millilitersFromWaterGoal(goal.value, goal.unit);
    default:
      return goal.value;
  }
}

export function builtInFlexGoalId(
  stat: FlexGoalStat,
  period: "daily" | "weekly",
) {
  return `${BUILT_IN_ID_PREFIX}${stat}-${period}`;
}

export function isBuiltInFlexGoalId(id: string) {
  return id.startsWith(BUILT_IN_ID_PREFIX);
}

export function builtInFlexGoals(clientGoals: ClientGoal[]): FlexGoal[] {
  return clientGoals.flatMap((goal): FlexGoal[] => {
    const stat = METRIC_TO_STAT[goal.metric as GoalMetric];
    if (!stat || (goal.period !== "daily" && goal.period !== "weekly")) {
      return [];
    }

    const periodLabel = goal.period === "daily" ? "Daily" : "Weekly";
    return [
      {
        id: builtInFlexGoalId(stat, goal.period),
        name: `${periodLabel} ${FLEX_GOAL_STATS[stat].label.toLowerCase()}`,
        stat,
        period: goal.period,
        measure: "total",
        direction: "atLeast",
        target: canonicalValue(goal, stat),
      },
    ];
  });
}

/**
 * Tiles used to store a basic daily goal ("steps", "distance", ...).
 * Map those to the matching built-in Flex Goal id.
 */
export function resolveTileGoalId(value: string | undefined) {
  if (!value || value === "none") {
    return undefined;
  }

  if (value in FLEX_GOAL_STATS) {
    return builtInFlexGoalId(value as FlexGoalStat, "daily");
  }

  return value;
}
