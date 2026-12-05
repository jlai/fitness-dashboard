import { InfoOutlined } from "@mui/icons-material";
import { IconButton, Popover, Typography } from "@mui/material";
import {
  bindPopover,
  bindTrigger,
  usePopupState,
} from "material-ui-popup-state/hooks";
import { useId } from "react";

import type { DataPoint } from "@generated/orval/fetch/google-health-api/models";
import { getAppName } from "@/api/data-point-source";

export function LogSourceInfoButton({
  dataPoint,
}: {
  dataPoint: Pick<DataPoint, "dataSource">;
}) {
  const popupId = useId();
  const popup = usePopupState({ variant: "popover", popupId });
  const source = dataPoint.dataSource;
  const appName =
    source?.application || source?.platform ? getAppName(dataPoint) : undefined;
  const deviceName = source?.device?.displayName;

  return (
    <>
      <IconButton
        aria-label="Log source"
        title="Log source"
        {...bindTrigger(popup)}
      >
        <InfoOutlined />
      </IconButton>
      <Popover
        {...bindPopover(popup)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-label": "Log source",
            sx: { p: 2, maxWidth: 280, overflowWrap: "anywhere" },
          },
        }}
      >
        <Typography variant="subtitle2">Source</Typography>
        <Typography variant="body2">
          {appName ?? deviceName ?? "Unknown"}
        </Typography>
        {appName && deviceName && (
          <Typography variant="body2" color="text.secondary">
            {deviceName}
          </Typography>
        )}
      </Popover>
    </>
  );
}
