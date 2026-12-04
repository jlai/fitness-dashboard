import { useId, useState } from "react";
import { useAtomValue } from "jotai";
import { FEATURE_CALENDAR_DAY_VIEW } from "@/config/feature-flags";
import { featureFlagsAtom } from "@/storage/settings";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
} from "@mui/material";

import {
  DEFAULT_CALENDAR_PAGE_SETTINGS,
  type CalendarPageSettings,
} from "@/config/calendar-stats";

export function CalendarDisplaySettings({
  settings,
  onSave,
  onClose,
}: {
  settings: CalendarPageSettings;
  onSave: (settings: CalendarPageSettings) => Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const dayViewEnabled = useAtomValue(featureFlagsAtom).includes(
    FEATURE_CALENDAR_DAY_VIEW,
  );
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const defaultView =
    draft.defaultView === "day" && !dayViewEnabled
      ? "month"
      : draft.defaultView;

  async function save() {
    setSaving(true);
    try {
      await onSave({ ...draft, defaultView });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={saving ? undefined : onClose}
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>Calendar settings</DialogTitle>
      <DialogContent>
        <Stack spacing={1} sx={{ pt: 1 }}>
          <TextField
            select
            label="Default view"
            value={defaultView}
            disabled={saving}
            onChange={(event) => {
              const defaultView = event.target.value;
              if (
                defaultView === "day" ||
                defaultView === "week" ||
                defaultView === "month"
              ) {
                setDraft((current) => ({ ...current, defaultView }));
              }
            }}
          >
            {dayViewEnabled && <MenuItem value="day">Day</MenuItem>}
            <MenuItem value="week">Week</MenuItem>
            <MenuItem value="month">Month</MenuItem>
          </TextField>
          <FormControlLabel
            label="Show days outside the current month"
            control={
              <Switch
                checked={draft.showOutsideMonth}
                disabled={saving}
                onChange={(_, showOutsideMonth) =>
                  setDraft((current) => ({ ...current, showOutsideMonth }))
                }
              />
            }
          />
          <FormControlLabel
            label="Show sleep"
            control={
              <Switch
                checked={draft.showSleep}
                disabled={saving}
                onChange={(_, showSleep) =>
                  setDraft((current) => ({ ...current, showSleep }))
                }
              />
            }
          />
          <FormControlLabel
            label="Show activities"
            control={
              <Switch
                checked={draft.showActivities}
                disabled={saving}
                onChange={(_, showActivities) =>
                  setDraft((current) => ({ ...current, showActivities }))
                }
              />
            }
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <Button loading={saving} onClick={() => void save()}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function calendarSettingsWithDefaults(
  settings: Partial<CalendarPageSettings> & Pick<CalendarPageSettings, "stats">,
): CalendarPageSettings {
  return { ...DEFAULT_CALENDAR_PAGE_SETTINGS, ...settings };
}
