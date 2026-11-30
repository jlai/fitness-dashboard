import {
  ArrowDownward,
  ArrowUpward,
  DeleteOutlined,
} from "@mui/icons-material";
import {
  Button,
  Checkbox,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  LinearProgress,
  Link as MuiLink,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import dayjs, { Dayjs } from "dayjs";
import { useAtomValue } from "jotai";
import NextLink from "next/link";
import React, { Suspense, useMemo, useState } from "react";

import { builtInFlexGoalId } from "@/flex-goals/built-in";
import { toCanonicalGoal } from "@/flex-goals/goal-units";
import { ErrorBoundary } from "@/components/error";
import { useUnits } from "@/config/units";
import {
  getGoalPeriodRange,
  goalEvaluationDay,
  goalProgress,
  isFlexGoalArchived,
  timedGoalDaysLeft,
  timedGoalStatus,
  type FlexGoalEvaluation,
} from "@/flex-goals/engine";
import {
  type FlexGoal,
  type FlexGoalLevel,
  type FlexGoalPeriod,
} from "@/flex-goals/types";
import {
  flexGoalLabel,
  formatGoalDate,
  useGoalThresholdUnits,
} from "@/flex-goals/units";
import { useFlexGoalEvaluation } from "@/flex-goals/use-flex-goal";
import {
  TIMED_STATUS_LABELS,
  useRecordTimedGoalResolution,
} from "@/flex-goals/use-timed-goal";
import { allFlexGoalsAtom } from "@/storage/flex-goals";

import { useSelectedDay } from "../state";

import { GoalScopesGate } from "./flex-goal-progress";
import { RenderDialogContentProps, TileWithDialog } from "./tile-with-dialog";
import { useTileSettings } from "./tile";

interface GoalsTileSettings {
  /** Goals to show, in display order */
  goalIds?: string[];
  /**
   * Show progress only up to the selected day. By default, weekly, monthly
   * and timed goals show their status at the end of the period.
   */
  pointInTime?: boolean;
}

const DEFAULT_SETTINGS: GoalsTileSettings = {
  goalIds: [builtInFlexGoalId("steps", "weekly")],
};

const PERIOD_TITLES: Record<FlexGoalPeriod, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  timed: "Timed",
};

/** Most archived goals to list in the tile */
const MAX_ARCHIVED_SHOWN = 5;

const LEVEL_COLORS: Record<
  FlexGoalLevel,
  "primary" | "info" | "success" | "secondary"
> = {
  none: "primary",
  minimum: "info",
  target: "success",
  stretch: "secondary",
};

const LEVEL_LABELS: Record<FlexGoalLevel, string | undefined> = {
  none: undefined,
  minimum: "Minimum met",
  target: "Target met",
  stretch: "Stretch met",
};

/** The selected goals in order, split into current and archived timed goals. */
function useVisibleGoals(goalIds: string[] = []) {
  const goals = useAtomValue(allFlexGoalsAtom);
  return useMemo(() => {
    const selected = goalIds.flatMap((id) => {
      const goal = goals.find((g) => g.id === id);
      return goal ? [goal] : [];
    });
    const archived = selected.filter((goal) => isFlexGoalArchived(goal));
    return {
      current: selected.filter((goal) => !archived.includes(goal)),
      archived,
    };
  }, [goals, goalIds]);
}

/**
 * The period is over and the goal has a minimum that wasn't reached. Mid
 * period, being below the minimum is normal, so nothing is flagged.
 */
function isBelowMinimum(goal: FlexGoal, evaluation: FlexGoalEvaluation) {
  return (
    goal.minimum !== undefined &&
    evaluation.level === "none" &&
    evaluation.range.end.isBefore(dayjs(), "day")
  );
}

function ProgressBar({
  goal,
  evaluation,
  belowMinimum = false,
}: {
  goal: FlexGoal;
  evaluation: FlexGoalEvaluation;
  belowMinimum?: boolean;
}) {
  const progress = goalProgress(goal, evaluation);
  return (
    <LinearProgress
      variant="determinate"
      value={progress * 100}
      color={belowMinimum ? "warning" : LEVEL_COLORS[evaluation.level]}
      aria-label={`${Math.round(progress * 100)}% of target`}
    />
  );
}

function GoalCaption({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="caption" color="text.secondary" component="div">
      {children}
    </Typography>
  );
}

function GoalProgressDetails({
  goal,
  day,
  today,
  pointInTime,
}: {
  goal: FlexGoal;
  day: Dayjs;
  today: Dayjs;
  pointInTime: boolean;
}) {
  // By default, the status at the end of the period (or today, if the period
  // hasn't ended yet)
  const evaluationDay = useMemo(
    () => goalEvaluationDay(goal, day, today, pointInTime),
    [goal, day, today, pointInTime],
  );
  const evaluation = useFlexGoalEvaluation(goal, evaluationDay);
  const units = useGoalThresholdUnits(goal);
  const belowMinimum = isBelowMinimum(goal, evaluation);
  const levelLabel = belowMinimum
    ? "Below minimum"
    : LEVEL_LABELS[evaluation.level];

  return (
    <>
      <ProgressBar
        goal={goal}
        evaluation={evaluation}
        belowMinimum={belowMinimum}
      />
      <GoalCaption>
        {units.format(evaluation.value)} /{" "}
        {units.format(toCanonicalGoal(goal).target)}
        {levelLabel && ` · ${levelLabel}`}
      </GoalCaption>
    </>
  );
}

function daysLeftLabel(goal: FlexGoal, today: Dayjs) {
  const daysLeft = timedGoalDaysLeft(goal, today);
  return daysLeft === 1 ? "Last day" : `${daysLeft} days left`;
}

/**
 * Timed goal progress up to a past day within the goal. Shows only what was
 * achieved by then; doesn't record a result.
 */
function PointInTimeTimedGoalDetails({
  goal,
  day,
}: {
  goal: FlexGoal;
  day: Dayjs;
}) {
  const evaluation = useFlexGoalEvaluation(goal, day);
  const units = useGoalThresholdUnits(goal);
  const levelLabel = LEVEL_LABELS[evaluation.level];

  return (
    <>
      <ProgressBar goal={goal} evaluation={evaluation} />
      <GoalCaption>
        {units.format(evaluation.value)} /{" "}
        {units.format(toCanonicalGoal(goal).target)} ·{" "}
        {levelLabel ?? daysLeftLabel(goal, day)}
      </GoalCaption>
    </>
  );
}

/** In-progress timed goal; records the result once it is decided. */
function ActiveTimedGoalDetails({
  goal,
  today,
}: {
  goal: FlexGoal;
  today: Dayjs;
}) {
  const evaluation = useFlexGoalEvaluation(goal, today);
  const units = useGoalThresholdUnits(goal);
  useRecordTimedGoalResolution(goal, evaluation, { markSeen: true });
  const status = timedGoalStatus(goal, evaluation, today);

  return (
    <>
      <ProgressBar goal={goal} evaluation={evaluation} />
      <GoalCaption>
        {units.format(evaluation.value)} /{" "}
        {units.format(toCanonicalGoal(goal).target)} ·{" "}
        {status === "active"
          ? daysLeftLabel(goal, today)
          : TIMED_STATUS_LABELS[status]}
      </GoalCaption>
    </>
  );
}

/** Finished timed goal: shows the stored result without fetching data. */
function ResolvedGoalDetails({ goal }: { goal: FlexGoal }) {
  const units = useGoalThresholdUnits(goal);
  useRecordTimedGoalResolution(goal, undefined, { markSeen: true });
  const resolution = goal.resolution!;
  const completed = resolution.status === "completed";

  return (
    <Typography
      variant="caption"
      component="div"
      color={completed ? "success.main" : "error.main"}
    >
      {completed ? "✓ Completed" : "✗ Failed"} ·{" "}
      {units.format(resolution.value)} /{" "}
      {units.format(toCanonicalGoal(goal).target)}
      {resolution.level === "stretch" && " · Stretch met"}
    </Typography>
  );
}

function TimedGoalDetails({
  goal,
  day,
  today,
  pointInTime,
}: {
  goal: FlexGoal;
  day: Dayjs;
  today: Dayjs;
  pointInTime: boolean;
}) {
  const { start } = getGoalPeriodRange(goal, today);
  const evaluationDay = goalEvaluationDay(goal, day, today, pointInTime);

  // Showing an earlier day's progress instead of the current status
  if (evaluationDay.isBefore(today, "day")) {
    if (evaluationDay.isBefore(start, "day")) {
      return <GoalCaption>Starts {formatGoalDate(goal.startDate)}</GoalCaption>;
    }

    return (
      <GoalScopesGate goal={goal}>
        <ErrorBoundary>
          <Suspense fallback={<LinearProgress />}>
            <PointInTimeTimedGoalDetails goal={goal} day={evaluationDay} />
          </Suspense>
        </ErrorBoundary>
      </GoalScopesGate>
    );
  }

  if (goal.resolution) {
    return <ResolvedGoalDetails goal={goal} />;
  }

  if (today.isBefore(start, "day")) {
    return <GoalCaption>Starts {formatGoalDate(goal.startDate)}</GoalCaption>;
  }

  return (
    <GoalScopesGate goal={goal}>
      <ErrorBoundary>
        <Suspense fallback={<LinearProgress />}>
          <ActiveTimedGoalDetails goal={goal} today={today} />
        </Suspense>
      </ErrorBoundary>
    </GoalScopesGate>
  );
}

function GoalRow({
  goal,
  day,
  today,
  pointInTime,
}: {
  goal: FlexGoal;
  day: Dayjs;
  today: Dayjs;
  pointInTime: boolean;
}) {
  const units = useUnits();

  return (
    <div className="py-1">
      <Typography variant="body2" noWrap>
        {flexGoalLabel(goal, units)}{" "}
        <Typography component="span" variant="caption" color="text.secondary">
          ({PERIOD_TITLES[goal.period].toLowerCase()})
        </Typography>
      </Typography>
      {goal.period === "timed" ? (
        <TimedGoalDetails
          goal={goal}
          day={day}
          today={today}
          pointInTime={pointInTime}
        />
      ) : (
        <GoalScopesGate goal={goal}>
          <ErrorBoundary>
            <Suspense fallback={<LinearProgress />}>
              <GoalProgressDetails
                goal={goal}
                day={day}
                today={today}
                pointInTime={pointInTime}
              />
            </Suspense>
          </ErrorBoundary>
        </GoalScopesGate>
      )}
    </div>
  );
}

function ArchivedGoalRow({ goal }: { goal: FlexGoal }) {
  const units = useUnits();
  const completed = goal.resolution?.status === "completed";

  return (
    <Typography variant="caption" component="div" noWrap>
      {completed ? "✓" : "✗"} {flexGoalLabel(goal, units)}
    </Typography>
  );
}

function ArchiveSection({ goals }: { goals: FlexGoal[] }) {
  const shown = goals.slice(0, MAX_ARCHIVED_SHOWN);
  const more = goals.length - shown.length;

  return (
    <div className="mb-2 opacity-80">
      <Typography variant="subtitle2" color="text.secondary" component="div">
        Archive
      </Typography>
      {shown.map((goal) => (
        <ArchivedGoalRow key={goal.id} goal={goal} />
      ))}
      {more > 0 && <GoalCaption>and {more} more</GoalCaption>}
    </div>
  );
}

export default function GoalsTileContent() {
  const [settings] = useTileSettings<GoalsTileSettings>(DEFAULT_SETTINGS);
  const { current, archived } = useVisibleGoals(settings.goalIds);
  const day = useSelectedDay();
  const today = useMemo(() => dayjs(), []);

  return (
    <TileWithDialog
      dialogProps={{ maxWidth: "sm", fullWidth: true }}
      dialogComponent={GoalsDialogContent}
    >
      <div className="size-full overflow-y-auto p-3 text-start">
        {current.length === 0 && archived.length === 0 ? (
          <Typography className="flex size-full items-center justify-center text-center">
            No Flex Goals to show. Click to set up.
          </Typography>
        ) : (
          <>
            {current.map((goal) => (
              <GoalRow
                key={goal.id}
                goal={goal}
                day={day}
                today={today}
                pointInTime={settings.pointInTime ?? false}
              />
            ))}
            {archived.length > 0 && <ArchiveSection goals={archived} />}
          </>
        )}
      </div>
    </TileWithDialog>
  );
}

function GoalListItem({
  goal,
  index,
  count,
  onMove,
  onRemove,
}: {
  goal: FlexGoal;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}) {
  const units = useUnits();

  return (
    <Stack direction="row" alignItems="center">
      <Typography className="grow" noWrap>
        {flexGoalLabel(goal, units)} ({PERIOD_TITLES[goal.period].toLowerCase()}
        )
      </Typography>
      <Tooltip title="Move up">
        <span>
          <IconButton
            aria-label="Move up"
            disabled={index === 0}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUpward />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Move down">
        <span>
          <IconButton
            aria-label="Move down"
            disabled={index === count - 1}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDownward />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Remove">
        <IconButton aria-label="Remove goal" onClick={() => onRemove(goal.id)}>
          <DeleteOutlined />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

function AddGoalSelect({
  goals,
  onAdd,
}: {
  goals: FlexGoal[];
  onAdd: (id: string) => void;
}) {
  const units = useUnits();
  if (goals.length === 0) return null;

  return (
    <TextField
      select
      size="small"
      fullWidth
      label="Add a goal"
      value=""
      className="mt-3"
      onChange={(e) => onAdd(e.target.value)}
    >
      {goals.map((goal) => (
        <MenuItem key={goal.id} value={goal.id}>
          {flexGoalLabel(goal, units)} (
          {PERIOD_TITLES[goal.period].toLowerCase()})
        </MenuItem>
      ))}
    </TextField>
  );
}

function PointInTimeCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Tooltip title="If this option is selected, show only the progress achieved up to the selected day">
      <FormControlLabel
        className="mt-3 block"
        control={
          <Checkbox
            checked={checked}
            onChange={(_, value) => onChange(value)}
          />
        }
        label="Show point-in-time progress"
      />
    </Tooltip>
  );
}

function GoalsDialogContent(props: RenderDialogContentProps) {
  const [settings, saveSettings] =
    useTileSettings<GoalsTileSettings>(DEFAULT_SETTINGS);
  const allGoals = useAtomValue(allFlexGoalsAtom);
  const [ids, setIds] = useState<string[]>(() =>
    (settings.goalIds ?? []).filter((id) => allGoals.some((g) => g.id === id)),
  );
  const [pointInTime, setPointInTime] = useState(settings.pointInTime ?? false);
  const selected = ids.flatMap((id) => allGoals.find((g) => g.id === id) ?? []);
  const available = allGoals.filter((goal) => !ids.includes(goal.id));

  const move = (from: number, to: number) => {
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    setIds(next);
  };

  const handleSave = () => {
    saveSettings({ ...settings, goalIds: ids, pointInTime });
    props.close();
  };

  return (
    <>
      <DialogTitle>Goals</DialogTitle>
      <DialogContent>
        {selected.length === 0 && (
          <Typography color="text.secondary">No goals selected.</Typography>
        )}
        {selected.map((goal, index) => (
          <GoalListItem
            key={goal.id}
            goal={goal}
            index={index}
            count={selected.length}
            onMove={move}
            onRemove={(id) => setIds(ids.filter((i) => i !== id))}
          />
        ))}
        <AddGoalSelect goals={available} onAdd={(id) => setIds([...ids, id])} />
        <PointInTimeCheckbox checked={pointInTime} onChange={setPointInTime} />
        <Typography variant="body2" className="mt-4">
          Manage Flex Goals in{" "}
          <MuiLink component={NextLink} href="/settings/goals">
            Settings &gt; Goals
          </MuiLink>
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={props.close}>Cancel</Button>
        <Button onClick={handleSave}>Save</Button>
      </DialogActions>
    </>
  );
}
