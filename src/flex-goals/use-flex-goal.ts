"use client";

import {
  useSuspenseQuery,
  type UseSuspenseQueryOptions,
} from "@tanstack/react-query";
import { Dayjs } from "dayjs";
import { useMemo } from "react";

import { buildDatapointsQuery } from "@/api/datapoints";
import {
  getSleepFromDataPoint,
  type SleepDataPoint,
} from "@/api/sleep/helpers";
import { sleepDailyValues } from "./sleep";
import type { ExerciseDataPoint } from "@/api/exercise/helpers";
import { buildTimeSeriesQuery, TimeSeriesEntry } from "@/api/times-series";

import {
  evaluateFlexGoal,
  getGoalPeriodRange,
  type DailyStatValue,
  type GoalPeriodRange,
} from "./engine";
import {
  FLEX_GOAL_STATS,
  toDailyStatValues,
  summarizeExercise,
  workoutDailyValues,
} from "./stats";
import type { FlexGoal } from "./types";

/** Query for a goal's daily values over a range. */
function buildFlexGoalDataQuery(
  goal: FlexGoal,
  { start, end }: GoalPeriodRange,
): UseSuspenseQueryOptions<unknown, Error, DailyStatValue[]> {
  const { resource } = FLEX_GOAL_STATS[goal.stat];

  if (goal.stat === "sleep-logs") {
    return {
      ...buildDatapointsQuery(
        "sleep",
        start.startOf("day"),
        end.startOf("day").add(1, "day"),
        { timeField: "civil" },
      ),
      select: ({ dataPoints }: { dataPoints: SleepDataPoint[] }) =>
        sleepDailyValues(dataPoints.map(getSleepFromDataPoint), goal),
    } as UseSuspenseQueryOptions<unknown, Error, DailyStatValue[]>;
  }

  if (resource) {
    return {
      ...buildTimeSeriesQuery<TimeSeriesEntry<unknown>>(resource, start, end),
      select: (entries: Array<TimeSeriesEntry<unknown>>) =>
        toDailyStatValues(goal.stat, entries),
    } as UseSuspenseQueryOptions<unknown, Error, DailyStatValue[]>;
  }

  return {
    ...buildDatapointsQuery(
      "exercise",
      start.startOf("day"),
      end.startOf("day").add(1, "day"),
    ),
    select: ({ dataPoints }: { dataPoints: ExerciseDataPoint[] }) =>
      workoutDailyValues(
        goal.stat,
        dataPoints.map(summarizeExercise),
        goal.minWorkoutMinutes,
        goal.minWorkoutBasis,
      ),
  } as UseSuspenseQueryOptions<unknown, Error, DailyStatValue[]>;
}

/** Evaluate a Flex Goal for the period containing `day` (suspends while loading). */
export function useFlexGoalEvaluation(goal: FlexGoal, day: Dayjs) {
  const range = getGoalPeriodRange(goal, day);
  const { data } = useSuspenseQuery(buildFlexGoalDataQuery(goal, range));

  return useMemo(() => evaluateFlexGoal(goal, data, day), [goal, data, day]);
}
