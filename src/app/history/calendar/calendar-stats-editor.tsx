import { useId, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { Delete as DeleteIcon } from "@material-symbols-svg/react/icons/delete";

import {
  CALENDAR_STAT_LABELS,
  CALENDAR_STAT_SECONDARY_LABELS,
  MAX_CALENDAR_STATS,
  supportsCalendarSpark,
  type CalendarStat,
  type CalendarStatDataType,
} from "@/config/calendar-stats";

import type { CalendarGoal } from "./calendar-stats";

const statTypes = Object.keys(CALENDAR_STAT_LABELS) as CalendarStatDataType[];
type SecondaryDisplay = CalendarStat["secondaryDisplay"];

function secondaryOptions(
  dataType: CalendarStatDataType,
  goals: ReadonlyMap<CalendarStatDataType, CalendarGoal>,
) {
  const options: SecondaryDisplay[] = ["none"];
  if (goals.has(dataType)) options.push("goal");
  if (supportsCalendarSpark(dataType)) options.push("spark");
  return options;
}

function validStat(
  stat: CalendarStat,
  goals: ReadonlyMap<CalendarStatDataType, CalendarGoal>,
): CalendarStat {
  return secondaryOptions(stat.dataType, goals).includes(stat.secondaryDisplay)
    ? stat
    : { ...stat, secondaryDisplay: "none" };
}

function StatRow({
  stat,
  availableTypes,
  options,
  disabled,
  onChange,
  onRemove,
}: {
  stat: CalendarStat;
  availableTypes: CalendarStatDataType[];
  options: SecondaryDisplay[];
  disabled: boolean;
  onChange: (stat: CalendarStat) => void;
  onRemove: () => void;
}) {
  const id = useId();
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <TextField
        id={`${id}-stat`}
        select
        label="Stat"
        size="small"
        value={stat.dataType}
        disabled={disabled}
        sx={{ flex: 1, minWidth: 0 }}
        onChange={(event) =>
          onChange({
            ...stat,
            dataType: event.target.value as CalendarStatDataType,
          })
        }
      >
        {availableTypes.map((type) => (
          <MenuItem key={type} value={type}>
            {CALENDAR_STAT_LABELS[type]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        id={`${id}-secondary`}
        select
        label="Secondary display"
        size="small"
        value={stat.secondaryDisplay}
        disabled={disabled}
        sx={{ flex: 1, minWidth: 0 }}
        onChange={(event) =>
          onChange({
            ...stat,
            secondaryDisplay: event.target.value as SecondaryDisplay,
          })
        }
      >
        {options.map((option) => (
          <MenuItem key={option} value={option}>
            {CALENDAR_STAT_SECONDARY_LABELS[option]}
          </MenuItem>
        ))}
      </TextField>
      <IconButton
        aria-label={`Remove ${CALENDAR_STAT_LABELS[stat.dataType]}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <DeleteIcon />
      </IconButton>
    </Stack>
  );
}

export function CalendarStatsEditor({
  stats,
  goals,
  onSave,
  onClose,
}: {
  stats: CalendarStat[];
  goals: ReadonlyMap<CalendarStatDataType, CalendarGoal>;
  onSave: (stats: CalendarStat[]) => Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const [draft, setDraft] = useState(stats);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const unusedTypes = statTypes.filter(
    (type) => !draft.some((stat) => stat.dataType === type),
  );

  async function save() {
    setSaving(true);
    setSaveFailed(false);
    try {
      await onSave(draft.map((stat) => validStat(stat, goals)));
      onClose();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={saving ? undefined : onClose}
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>Stats to display</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {draft.map((stat, index) => (
            <StatRow
              key={index}
              stat={validStat(stat, goals)}
              options={secondaryOptions(stat.dataType, goals)}
              disabled={saving}
              availableTypes={statTypes.filter(
                (type) => type === stat.dataType || unusedTypes.includes(type),
              )}
              onChange={(next) =>
                setDraft((current) =>
                  current.map((item, i) =>
                    i === index ? validStat(next, goals) : item,
                  ),
                )
              }
              onRemove={() =>
                setDraft((current) => current.filter((_, i) => i !== index))
              }
            />
          ))}
          <Button
            sx={{ alignSelf: "flex-start" }}
            disabled={
              saving ||
              draft.length >= MAX_CALENDAR_STATS ||
              !unusedTypes.length
            }
            onClick={() =>
              setDraft([
                ...draft,
                { dataType: unusedTypes[0], secondaryDisplay: "none" },
              ])
            }
          >
            Add stat
          </Button>
          {saveFailed && (
            <Alert severity="error">
              Unable to save calendar stats. Try again.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
