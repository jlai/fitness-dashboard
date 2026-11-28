"use client";

import { useSetAtom } from "jotai";
import { useEffect } from "react";

import { saveFlexGoalAtom } from "@/storage/flex-goals";

import { timedGoalStatus, type FlexGoalEvaluation } from "./engine";
import type { FlexGoal, FlexGoalTimedStatus } from "./types";

export const TIMED_STATUS_LABELS: Record<FlexGoalTimedStatus, string> = {
  upcoming: "Upcoming",
  active: "In progress",
  completed: "Completed",
  failed: "Failed",
};

/**
 * Store a timed goal's result the first time it's evaluated as completed or
 * failed, so it doesn't change later and can be archived.
 *
 * With `markSeen` (the dashboard Goals tile), also record when the result
 * was first shown; goals are only archived after the user has seen them.
 */
export function useRecordTimedGoalResolution(
  goal: FlexGoal,
  evaluation: FlexGoalEvaluation | undefined,
  { markSeen }: { markSeen: boolean },
) {
  const saveGoal = useSetAtom(saveFlexGoalAtom);
  const status =
    goal.period === "timed" ? timedGoalStatus(goal, evaluation) : undefined;
  const level = evaluation?.level;
  const value = evaluation?.value;

  useEffect(() => {
    if (goal.period !== "timed") {
      return;
    }

    const now = new Date().toISOString();

    if (
      !goal.resolution &&
      level !== undefined &&
      value !== undefined &&
      (status === "completed" || status === "failed")
    ) {
      void saveGoal({
        ...goal,
        resolution: {
          status,
          level,
          value,
          resolvedAt: now,
          ...(markSeen ? { seenAt: now } : {}),
        },
      });
    } else if (goal.resolution && !goal.resolution.seenAt && markSeen) {
      void saveGoal({
        ...goal,
        resolution: { ...goal.resolution, seenAt: now },
      });
    }
  }, [goal, status, level, value, markSeen, saveGoal]);
}
