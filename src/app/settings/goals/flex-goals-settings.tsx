"use client";

import { DeleteOutlined, EditOutlined } from "@mui/icons-material";
import {
  Button,
  Chip,
  IconButton,
  Stack,
  TableCell,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { useAtomValue, useSetAtom } from "jotai";
import { useConfirm } from "material-ui-confirm";
import { Suspense, useMemo, useState } from "react";

import { ErrorBoundary } from "@/components/error";
import { RequireScopes } from "@/components/require-scopes";
import { FLEX_GOAL_STATS } from "@/flex-goals/stats";
import {
  getGoalPeriodRange,
  isFlexGoalArchived,
  timedGoalDaysLeft,
  timedGoalStatus,
} from "@/flex-goals/engine";
import type {
  FlexGoal,
  FlexGoalLevel,
  FlexGoalTimedStatus,
} from "@/flex-goals/types";
import { useFlexGoalEvaluation } from "@/flex-goals/use-flex-goal";
import {
  TIMED_STATUS_LABELS,
  useRecordTimedGoalResolution,
} from "@/flex-goals/use-timed-goal";
import { deleteFlexGoalAtom, flexGoalsAtom } from "@/storage/flex-goals";

import { SettingsRow } from "../common";

import { FlexGoalEditorDialog } from "./flex-goal-editor";
import { describeFlexGoal, useGoalThresholdUnits } from "@/flex-goals/units";
import { useUnits } from "@/config/units";

const CURRENT_PERIOD_LABELS = {
  daily: "Today",
  weekly: "This week",
  monthly: "This month",
  timed: "So far",
};

const TIMED_STATUS_COLORS: Record<
  FlexGoalTimedStatus,
  "default" | "info" | "success" | "error"
> = {
  upcoming: "default",
  active: "info",
  completed: "success",
  failed: "error",
};

const LEVEL_CHIPS: Record<
  FlexGoalLevel,
  { label: string; color: "default" | "info" | "success" | "secondary" }
> = {
  none: { label: "In progress", color: "default" },
  minimum: { label: "Minimum met", color: "info" },
  target: { label: "Target met", color: "success" },
  stretch: { label: "Stretch met", color: "secondary" },
};

function GoalProgress({ goal }: { goal: FlexGoal }) {
  const today = useMemo(() => dayjs(), []);
  const evaluation = useFlexGoalEvaluation(goal, today);
  const thresholdUnits = useGoalThresholdUnits(goal);
  // Seen is only recorded on the dashboard, which controls archiving
  useRecordTimedGoalResolution(goal, evaluation, { markSeen: false });

  let chip: { label: string; color: string } = LEVEL_CHIPS[evaluation.level];
  if (goal.period === "timed") {
    const status = timedGoalStatus(goal, evaluation, today);
    chip = {
      label:
        status === "active"
          ? `${timedGoalDaysLeft(goal, today)} days left`
          : TIMED_STATUS_LABELS[status],
      color: TIMED_STATUS_COLORS[status],
    };
  }

  return (
    <Stack alignItems="flex-end" spacing={0.5}>
      <Typography variant="body2">
        {CURRENT_PERIOD_LABELS[goal.period]}:{" "}
        {thresholdUnits.format(evaluation.value)}
      </Typography>
      <Chip size="small" label={chip.label} color={chip.color as "default"} />
    </Stack>
  );
}

/** A timed goal that has finished or not started yet: no data to fetch. */
function TimedGoalStatusChip({ goal }: { goal: FlexGoal }) {
  const thresholdUnits = useGoalThresholdUnits(goal);
  const status = timedGoalStatus(goal, undefined);
  const resolution = goal.resolution;

  return (
    <Stack alignItems="flex-end" spacing={0.5}>
      {resolution && (
        <Typography variant="body2">
          Final: {thresholdUnits.format(resolution.value)}
        </Typography>
      )}
      <Chip
        size="small"
        label={TIMED_STATUS_LABELS[status]}
        color={TIMED_STATUS_COLORS[status]}
      />
    </Stack>
  );
}

function GoalProgressCell({ goal }: { goal: FlexGoal }) {
  const { requiredScopes } = FLEX_GOAL_STATS[goal.stat];

  if (goal.period === "timed") {
    const { start } = getGoalPeriodRange(goal, dayjs());
    if (goal.resolution || dayjs().isBefore(start, "day")) {
      return <TimedGoalStatusChip goal={goal} />;
    }
  }

  return (
    <RequireScopes
      scopes={requiredScopes}
      compact
      name={FLEX_GOAL_STATS[goal.stat].label}
    >
      <ErrorBoundary>
        <Suspense
          fallback={
            <Typography variant="body2" color="text.secondary">
              Loading…
            </Typography>
          }
        >
          <GoalProgress goal={goal} />
        </Suspense>
      </ErrorBoundary>
    </RequireScopes>
  );
}

function FlexGoalRow({
  goal,
  onEdit,
}: {
  goal: FlexGoal;
  onEdit: (goal: FlexGoal) => void;
}) {
  const { description, thresholds } = describeFlexGoal(goal, useUnits());
  const deleteGoal = useSetAtom(deleteFlexGoalAtom);
  const confirm = useConfirm();

  const handleDelete = async () => {
    const { confirmed } = await confirm({
      title: "Delete Flex Goal?",
      description: goal.name ?? description,
      confirmationText: "Delete",
    });
    if (confirmed) {
      await deleteGoal(goal.id);
    }
  };

  return (
    <TableRow>
      <TableCell>
        <Typography variant="subtitle1">{goal.name ?? description}</Typography>
        {goal.name && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary">
          {thresholds}
        </Typography>
      </TableCell>
      <TableCell align="right">
        <Stack direction="row" alignItems="center" justifyContent="flex-end">
          <GoalProgressCell goal={goal} />
          <GoalActions
            onEdit={() => onEdit(goal)}
            onDelete={() => void handleDelete()}
          />
        </Stack>
      </TableCell>
    </TableRow>
  );
}

function GoalActions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <Tooltip title="Edit">
        <IconButton aria-label="Edit goal" onClick={onEdit}>
          <EditOutlined />
        </IconButton>
      </Tooltip>
      <Tooltip title="Delete">
        <IconButton aria-label="Delete goal" onClick={onDelete}>
          <DeleteOutlined />
        </IconButton>
      </Tooltip>
    </>
  );
}

type EditorState = { goal?: FlexGoal } | null;

function ArchivedGoalsHeading() {
  return (
    <TableRow>
      <TableCell colSpan={2}>
        <Typography variant="subtitle1" color="text.secondary">
          Archived timed goals
        </Typography>
      </TableCell>
    </TableRow>
  );
}

export function FlexGoalsSettings() {
  const goals = useAtomValue(flexGoalsAtom);
  const [editor, setEditor] = useState<EditorState>(null);
  const archived = goals.filter((goal) => isFlexGoalArchived(goal));
  const current = goals.filter((goal) => !archived.includes(goal));
  const editGoal = (goal: FlexGoal) => setEditor({ goal });

  return (
    <>
      <SettingsRow
        title="Flex Goals"
        action={<Button onClick={() => setEditor({})}>Add goal</Button>}
      >
        Create your own daily, weekly or monthly goals, or timed goals with a
        deadline, with optional minimum and stretch targets. Goals can also
        count the days you hit a daily target.
      </SettingsRow>
      {current.map((goal) => (
        <FlexGoalRow key={goal.id} goal={goal} onEdit={editGoal} />
      ))}
      {archived.length > 0 && <ArchivedGoalsHeading />}
      {archived.map((goal) => (
        <FlexGoalRow key={goal.id} goal={goal} onEdit={editGoal} />
      ))}
      {editor && (
        <FlexGoalEditorDialog
          open
          goal={editor.goal}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
