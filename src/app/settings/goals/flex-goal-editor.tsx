"use client";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Paper,
  Typography,
} from "@mui/material";
import dayjs, { Dayjs } from "dayjs";
import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import {
  Controller,
  FormContainer,
  SelectElement,
  TextFieldElement,
  ToggleButtonGroupElement,
  useFormContext,
  useWatch,
} from "react-hook-form-mui";
import { DatePickerElement } from "react-hook-form-mui/date-pickers";

import { FormRow, FormRows } from "@/components/forms/form-row";
import { useUnits } from "@/config/units";
import {
  maxTimedGoalDays,
  measuresForPeriod,
  periodsForStat,
  thresholdDirection,
  validateFlexGoal,
} from "@/flex-goals/engine";
import {
  convertGoalValue,
  preferredGoalUnit,
  toCanonicalGoal,
} from "@/flex-goals/goal-units";
import {
  canChooseDirection,
  FLEX_GOAL_STATS,
  isBuiltInOnlyStat,
  MIN_TIME_BASIS_LABELS,
} from "@/flex-goals/stats";
import {
  FLEX_GOAL_STAT_IDS,
  type FlexGoal,
  type FlexGoalDirection,
  type FlexGoalMeasure,
  type FlexGoalPeriod,
  FLEX_GOAL_MIN_TIME_BASES,
  type FlexGoalMinTimeBasis,
  type FlexGoalStat,
  type FlexGoalUnit,
} from "@/flex-goals/types";
import { DEFAULT_SLEEP_WINDOW } from "@/flex-goals/sleep";
import {
  saveFlexGoalAtom,
  sleepFlexGoalsEnabledAtom,
} from "@/storage/flex-goals";

import {
  DAYS_UNITS,
  useGoalValueUnits,
  type GoalValueUnits,
} from "@/flex-goals/units";

import { SleepTimeControls } from "./sleep-time-controls";

type NumberInput = number | string;

interface GoalFormValues {
  name: string;
  stat: FlexGoalStat;
  period: FlexGoalPeriod;
  measure: FlexGoalMeasure;
  direction: FlexGoalDirection;
  dailyTarget: NumberInput;
  minimum: NumberInput;
  target: NumberInput;
  stretch: NumberInput;
  startDate: Dayjs | null;
  endDate: Dayjs | null;
  minSleepHours: NumberInput;
  sleepWindow: [number, number] | null;
  minWorkoutMinutes: NumberInput;
  minWorkoutBasis: FlexGoalMinTimeBasis;
}

const DATE_FORMAT = "YYYY-MM-DD";

const STAT_OPTIONS = FLEX_GOAL_STAT_IDS.filter(
  (id) => !isBuiltInOnlyStat(id),
).map((id) => ({
  id,
  label: FLEX_GOAL_STATS[id].label,
}));

const PERIOD_LABELS: Record<FlexGoalPeriod, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  timed: "Timed (by a deadline)",
};

function measureLabel(measure: FlexGoalMeasure, stat: FlexGoalStat) {
  switch (measure) {
    case "total": {
      const config = FLEX_GOAL_STATS[stat];
      return config.totalLabel ?? `Total ${config.label.toLowerCase()}`;
    }
    case "average":
      return "Daily average";
    case "days":
      return "Days hitting a daily target";
  }
}

const MIN_TIME_BASIS_OPTIONS = FLEX_GOAL_MIN_TIME_BASES.map((id) => ({
  id,
  label: MIN_TIME_BASIS_LABELS[id],
}));

const DIRECTION_OPTIONS = [
  { id: "atLeast", label: "At least" },
  { id: "atMost", label: "At most" },
];

function roundForInput(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * A stored value for the form. Values in the unit the user prefers are shown
 * exactly as stored; others are converted (and rounded) from their unit.
 */
function toInput(
  value: number | undefined,
  storedUnit: FlexGoalUnit | undefined,
  unit: FlexGoalUnit | undefined,
) {
  if (value === undefined) return "";
  return storedUnit === unit
    ? value
    : roundForInput(convertGoalValue(value, storedUnit, unit));
}

function parseInput(value: NumberInput) {
  if (value === "" || value === undefined || value === null) {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

function goalToFormValues(
  goal: FlexGoal | undefined,
  unit: FlexGoalUnit | undefined,
): GoalFormValues {
  const today = dayjs().startOf("day");

  if (!goal) {
    return {
      name: "",
      stat: "steps",
      period: "daily",
      measure: "total",
      direction: "atLeast",
      dailyTarget: "",
      minimum: "",
      target: "",
      stretch: "",
      startDate: today,
      endDate: today.endOf("week").startOf("day"),
      minSleepHours: "",
      sleepWindow: DEFAULT_SLEEP_WINDOW,
      minWorkoutMinutes: "",
      minWorkoutBasis: "duration",
    };
  }

  // Day counts have no unit
  const thresholdUnit = goal.measure === "days" ? goal.unit : unit;
  return {
    name: goal.name ?? "",
    stat: goal.stat,
    period: periodsForStat(goal.stat).includes(goal.period)
      ? goal.period
      : periodsForStat(goal.stat)[0],
    measure: goal.measure,
    direction: goal.direction,
    dailyTarget: toInput(goal.dailyTarget, goal.unit, unit),
    minimum: toInput(goal.minimum, goal.unit, thresholdUnit),
    target: toInput(goal.target, goal.unit, thresholdUnit),
    stretch: toInput(goal.stretch, goal.unit, thresholdUnit),
    startDate: goal.startDate ? dayjs(goal.startDate) : today,
    endDate: goal.endDate
      ? dayjs(goal.endDate)
      : today.endOf("week").startOf("day"),
    minSleepHours: goal.minSleepHours ?? "",
    sleepWindow:
      goal.stat === "sleep-logs"
        ? (goal.sleepWindow ?? null)
        : DEFAULT_SLEEP_WINDOW,
    minWorkoutMinutes: goal.minWorkoutMinutes ?? "",
    minWorkoutBasis: goal.minWorkoutBasis ?? "duration",
  };
}

/** Whether two goals measure the same thing (ignoring name and result). */
function sameDefinition(a: FlexGoal, b: FlexGoal) {
  // Compare in canonical units, so a changed unit preference isn't a change
  const definition = (goal: FlexGoal) => {
    const { name, resolution, createdAt, updatedAt, ...rest } =
      toCanonicalGoal(goal);
    void name;
    void resolution;
    void createdAt;
    void updatedAt;
    return JSON.stringify(rest, (_key, value: unknown) =>
      typeof value === "number" ? Math.round(value * 1e6) / 1e6 : value,
    );
  };
  return definition(a) === definition(b);
}

function formValuesToGoal(
  id: string,
  values: GoalFormValues,
  unit: FlexGoalUnit | undefined,
): FlexGoal {
  const goal: FlexGoal = {
    id,
    stat: values.stat,
    period: values.period,
    measure: values.measure,
    direction: canChooseDirection(values.stat) ? values.direction : "atLeast",
    target: parseInput(values.target) ?? NaN,
  };
  if (unit) goal.unit = unit;

  const name = values.name.trim();
  if (name) goal.name = name;

  // Calorie goals can be either direction, so a minimum is ambiguous
  const minimum = canChooseDirection(values.stat)
    ? undefined
    : parseInput(values.minimum);
  if (minimum !== undefined) goal.minimum = minimum;

  const stretch = parseInput(values.stretch);
  if (stretch !== undefined) goal.stretch = stretch;

  if (values.measure === "days") {
    const dailyTarget = parseInput(values.dailyTarget);
    if (dailyTarget !== undefined) goal.dailyTarget = dailyTarget;
  }

  if (values.period === "timed") {
    if (values.startDate?.isValid()) {
      goal.startDate = values.startDate.format(DATE_FORMAT);
    }
    if (values.endDate?.isValid()) {
      goal.endDate = values.endDate.format(DATE_FORMAT);
    }
  }

  if (values.stat === "exercises" && values.minWorkoutMinutes !== "") {
    goal.minWorkoutMinutes = Number(values.minWorkoutMinutes);
  }
  if (values.stat === "exercises" && values.minWorkoutBasis !== "duration") {
    goal.minWorkoutBasis = values.minWorkoutBasis;
  }

  if (values.stat === "sleep-logs") {
    goal.minSleepHours = parseInput(values.minSleepHours);
    if (values.sleepWindow) goal.sleepWindow = values.sleepWindow;
  }
  return goal;
}

function NumberField({
  name,
  label,
  unitLabel,
  helperText,
  required,
}: {
  name: keyof GoalFormValues;
  label: string;
  unitLabel: string;
  helperText?: string;
  required?: boolean;
}) {
  return (
    <TextFieldElement
      name={name}
      label={label}
      type="number"
      required={required}
      helperText={helperText}
      slotProps={{
        htmlInput: { min: 0, step: "any" },
        input: {
          endAdornment: (
            <InputAdornment position="end">{unitLabel}</InputAdornment>
          ),
        },
      }}
    />
  );
}

/** Keep dependent fields valid when the stat or period changes. */
function useDependentFieldDefaults() {
  const { setValue, getValues } = useFormContext<GoalFormValues>();
  const stat = useWatch<GoalFormValues, "stat">({ name: "stat" });
  const period = useWatch<GoalFormValues, "period">({ name: "period" });
  const previousStat = useRef(stat);

  useEffect(() => {
    if (previousStat.current !== stat) {
      previousStat.current = stat;
      setValue("direction", FLEX_GOAL_STATS[stat].defaultDirection);
    }
  }, [stat, setValue]);

  useEffect(() => {
    const periods = periodsForStat(stat);
    const selectedPeriod = periods.includes(period) ? period : periods[0];
    if (selectedPeriod !== period) setValue("period", selectedPeriod);
    const measures = measuresForPeriod(selectedPeriod, stat);
    if (!measures.includes(getValues("measure"))) {
      setValue("measure", measures[0]);
    }
  }, [period, stat, getValues, setValue]);
}

function TimedGoalFields() {
  const stat = useWatch<GoalFormValues, "stat">({ name: "stat" });
  const startDate = useWatch<GoalFormValues, "startDate">({
    name: "startDate",
  });

  return (
    <FormRow>
      <DatePickerElement name="startDate" label="Start date" required />
      <DatePickerElement
        name="endDate"
        label="Deadline"
        required
        minDate={startDate ?? undefined}
        maxDate={startDate?.add(maxTimedGoalDays(stat) - 1, "day")}
      />
    </FormRow>
  );
}

function SleepGoalFields() {
  return (
    <Paper
      component="section"
      variant="outlined"
      sx={{ p: 2, display: "grid", gap: 2 }}
    >
      <Typography component="h2" variant="h6">
        Qualifying sleep logs
      </Typography>
      <p>
        Only the main sleep of the night is counted. Naps and sleep logs
        separated by more than an hour do not count towards minimum sleep time.
      </p>
      <FormRow>
        <NumberField
          name="minSleepHours"
          label="Minimum hours asleep"
          unitLabel="h"
          helperText="Optional"
        />
      </FormRow>
      <FormRow>
        <Controller<GoalFormValues, "sleepWindow">
          name="sleepWindow"
          render={({ field }) => (
            <SleepTimeControls value={field.value} onChange={field.onChange} />
          )}
        />
      </FormRow>
    </Paper>
  );
}

function daysMeasureDescription(period: FlexGoalPeriod) {
  switch (period) {
    case "weekly":
      return "Counts days in the week (up to 7)";
    case "monthly":
      return "Counts days in the month (up to 31)";
    default:
      return "Counts days between the start date and the deadline";
  }
}

function GoalEditorFields({ statUnits }: { statUnits: GoalValueUnits }) {
  const sleepEnabled = useAtomValue(sleepFlexGoalsEnabledAtom);
  useDependentFieldDefaults();
  const stat = useWatch<GoalFormValues, "stat">({ name: "stat" });
  const period = useWatch<GoalFormValues, "period">({ name: "period" });
  const measure = useWatch<GoalFormValues, "measure">({ name: "measure" });
  const minBasis = useWatch<GoalFormValues, "minWorkoutBasis">({
    name: "minWorkoutBasis",
  });
  const direction = useWatch<GoalFormValues, "direction">({
    name: "direction",
  });

  const isDays = measure === "days";
  const thresholdUnits = isDays ? DAYS_UNITS : statUnits;
  const betterIsHigher =
    thresholdDirection({ measure, direction }) === "atLeast";

  return (
    <FormRows mt={1}>
      <FormRow>
        <TextFieldElement
          name="name"
          label="Name"
          helperText="Optional"
          fullWidth
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
      </FormRow>
      <FormRow>
        <SelectElement
          name="stat"
          label="Stat"
          options={STAT_OPTIONS.filter(
            (option) => sleepEnabled || option.id !== "sleep-logs",
          )}
          className="min-w-[200px]"
        />
        <SelectElement
          name="period"
          label="Period"
          options={periodsForStat(stat).map((id) => ({
            id,
            label: PERIOD_LABELS[id],
          }))}
          className="min-w-[150px]"
        />
        <SelectElement
          name="measure"
          label="Measure"
          options={measuresForPeriod(period, stat).map((id) => ({
            id,
            label: measureLabel(id, stat),
          }))}
          className="min-w-[200px]"
        />
      </FormRow>
      {period === "timed" && <TimedGoalFields />}
      {stat === "sleep-logs" && <SleepGoalFields />}
      {stat === "exercises" && (
        <FormRow alignItems="flex-start">
          <NumberField
            name="minWorkoutMinutes"
            label="Minimum time"
            unitLabel="min"
            helperText={
              minBasis === "duration"
                ? "Optional; shorter activities don't count"
                : "Activities without heart rate don't count"
            }
          />
          <SelectElement
            name="minWorkoutBasis"
            label="Minimum applies to"
            options={MIN_TIME_BASIS_OPTIONS}
            className="min-w-[200px]"
          />
        </FormRow>
      )}
      <FormRow>
        {canChooseDirection(stat) && (
          <ToggleButtonGroupElement
            exclusive
            enforceAtLeastOneSelected
            name="direction"
            label={isDays ? "Each day's value should be" : "Value should be"}
            options={DIRECTION_OPTIONS}
          />
        )}
        {isDays && (
          <NumberField
            name="dailyTarget"
            label="Daily target"
            unitLabel={statUnits.label}
            required
          />
        )}
      </FormRow>
      <FormRow alignItems="flex-start">
        {!canChooseDirection(stat) && (
          <NumberField
            name="minimum"
            label="Minimum"
            unitLabel={thresholdUnits.label}
            helperText="Optional"
          />
        )}
        <NumberField
          name="target"
          label="Target"
          unitLabel={thresholdUnits.label}
          required
        />
        <NumberField
          name="stretch"
          label="Stretch goal"
          unitLabel={thresholdUnits.label}
          helperText={
            betterIsHigher ? "Optional, above target" : "Optional, below target"
          }
        />
      </FormRow>
      {isDays && (
        <Alert severity="info">
          {daysMeasureDescription(period)} where the daily target was hit.
        </Alert>
      )}
    </FormRows>
  );
}

function GoalEditorBody({
  goalId,
  original,
  onClose,
}: {
  goalId: string;
  original?: FlexGoal;
  onClose: () => void;
}) {
  const { handleSubmit } = useFormContext<GoalFormValues>();
  const stat = useWatch<GoalFormValues, "stat">({ name: "stat" });
  const statUnits = useGoalValueUnits(stat);
  const units = useUnits();
  const saveGoal = useSetAtom(saveFlexGoalAtom);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const submit = handleSubmit(async (values) => {
    const goal = formValuesToGoal(
      goalId,
      values,
      preferredGoalUnit(values.stat, units),
    );
    const now = new Date().toISOString();
    goal.createdAt = original?.createdAt ?? now;
    goal.updatedAt = now;
    // Keep a timed goal's result unless what it measures changed
    if (original?.resolution && sameDefinition(original, goal)) {
      goal.resolution = original.resolution;
    }
    const validationErrors = validateFlexGoal(goal);
    if (!Number.isFinite(goal.target)) {
      validationErrors.unshift("A target is required");
    }

    setErrors(validationErrors);
    if (validationErrors.length > 0) {
      return;
    }

    setSaving(true);
    try {
      await saveGoal(goal);
      onClose();
    } finally {
      setSaving(false);
    }
  });

  return (
    <>
      <DialogContent>
        <GoalEditorFields statUnits={statUnits} />
        {errors.length > 0 && (
          <Alert severity="error" className="mt-4">
            {errors.map((error) => (
              <div key={error}>{error}</div>
            ))}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={() => void submit()} disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </>
  );
}

export function FlexGoalEditorDialog({
  open,
  goal,
  onClose,
}: {
  open: boolean;
  /** Goal to edit, or undefined to create one */
  goal?: FlexGoal;
  onClose: () => void;
}) {
  const unit = preferredGoalUnit(goal?.stat ?? "steps", useUnits());
  // Stable id for a new goal while the dialog is open
  const [newId] = useState(() => crypto.randomUUID());

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{goal ? "Edit Flex Goal" : "Add Flex Goal"}</DialogTitle>
      <FormContainer defaultValues={goalToFormValues(goal, unit)}>
        <GoalEditorBody
          goalId={goal?.id ?? newId}
          original={goal}
          onClose={onClose}
        />
      </FormContainer>
    </Dialog>
  );
}
