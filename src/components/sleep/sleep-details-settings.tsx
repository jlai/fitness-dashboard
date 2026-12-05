import { Settings } from "@mui/icons-material";
import {
  Checkbox,
  FormControlLabel,
  IconButton,
  Popover,
  Stack,
  Tooltip,
} from "@mui/material";
import { useAtom } from "jotai";
import { useState } from "react";

import { sleepDetailsAtom } from "@/storage/settings";

export function SleepDetailsSettings() {
  const [settings, setSettings] = useAtom(sleepDetailsAtom);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title="Sleep details settings">
        <IconButton
          aria-label="Sleep details settings"
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <Settings />
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Stack sx={{ p: 2 }}>
          <FormControlLabel
            label="Hide detailed graphs"
            control={
              <Checkbox
                checked={settings.hideDetailedGraphs ?? false}
                onChange={(_, checked) =>
                  void setSettings((previous) => ({
                    ...previous,
                    hideDetailedGraphs: checked,
                  }))
                }
              />
            }
          />
        </Stack>
      </Popover>
    </>
  );
}
