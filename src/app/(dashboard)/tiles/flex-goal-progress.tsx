import { Link as MuiLink, Typography } from "@mui/material";
import { Dayjs } from "dayjs";
import NextLink from "next/link";
import { useAtomValue } from "jotai";
import React, { useMemo } from "react";

import { useMissingScopes } from "@/api/auth";
import { getScopeNameList } from "@/config/scopes";
import { useUnits } from "@/config/units";
import { goalProgress } from "@/flex-goals/engine";
import { FLEX_GOAL_STATS } from "@/flex-goals/stats";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalLabel } from "@/flex-goals/units";
import { useFlexGoalEvaluation } from "@/flex-goals/use-flex-goal";
import { allFlexGoalsAtom } from "@/storage/flex-goals";

/** Options for a tile's goal picker: user-defined and built-in Flex Goals. */
export function useFlexGoalOptions() {
  const goals = useAtomValue(allFlexGoalsAtom);
  const units = useUnits();
  return useMemo(
    () =>
      goals.map((goal) => ({ id: goal.id, label: flexGoalLabel(goal, units) })),
    [goals, units],
  );
}

export function useFlexGoal(id: string | undefined) {
  const goals = useAtomValue(allFlexGoalsAtom);
  return id ? goals.find((goal) => goal.id === id) : undefined;
}

type ProgressRenderer = (
  /** 0 to 1 toward the target, or undefined if the goal doesn't exist */
  progress: number | undefined,
  goal: FlexGoal | undefined,
) => React.ReactNode;

function FlexGoalProgress({
  goal,
  day,
  children,
}: {
  goal: FlexGoal;
  day: Dayjs;
  children: ProgressRenderer;
}) {
  const evaluation = useFlexGoalEvaluation(goal, day);
  return children(goalProgress(goal, evaluation), goal);
}

/**
 * Render progress toward a Flex Goal for the period containing `day`.
 * Suspends while loading.
 */
export function WithFlexGoalProgress({
  goalId,
  day,
  children,
}: {
  goalId: string | undefined;
  day: Dayjs;
  children: ProgressRenderer;
}) {
  const goal = useFlexGoal(goalId);

  if (!goal) {
    return children(undefined, undefined);
  }

  return (
    <GoalScopesGate goal={goal}>
      <FlexGoalProgress goal={goal} day={day}>
        {children}
      </FlexGoalProgress>
    </GoalScopesGate>
  );
}

/**
 * Shows a plain notice when the goal's data needs more permissions.
 * Unlike RequireScopes, it renders no button, so it's safe inside a
 * clickable tile (which is itself a button).
 */
export function GoalScopesGate({
  goal,
  children,
}: {
  goal: FlexGoal;
  children: React.ReactNode;
}) {
  const stat = FLEX_GOAL_STATS[goal.stat];
  const missingScopes = useMissingScopes(stat.requiredScopes);

  if (missingScopes.length > 0) {
    return (
      <Typography variant="caption" color="warning.main" component="div">
        {stat.label} needs permission to read {getScopeNameList(missingScopes)}
      </Typography>
    );
  }

  return children;
}

/** Helper text for tile goal pickers, pointing to where goals are managed. */
export function FlexGoalsHelperText() {
  return (
    <>
      Manage Flex Goals in{" "}
      <MuiLink component={NextLink} href="/settings/goals">
        Settings &gt; Goals
      </MuiLink>
    </>
  );
}
