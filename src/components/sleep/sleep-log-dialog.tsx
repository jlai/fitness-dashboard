import type { Dayjs } from "dayjs";
import { lazy, Suspense } from "react";

import {
  getSleepFromDataPoint,
  type SleepDataPoint,
} from "@/api/sleep/helpers";
import { ResponsiveDialog } from "@/components/dialogs/responsive-dialog";
import { LogSourceInfoButton } from "@/components/log-source-info-button";
import { DateFormats } from "@/utils/date-formats";

import { DeleteSleepLogButton } from "./delete-sleep-log-button";
import { SleepDetailsSettings } from "./sleep-details-settings";

const SleepDetailsDialogContent = lazy(() => import("./sleep-details-dialog"));

export function SleepLogDialog({
  dataPoint,
  endTime,
  open,
  onClose,
}: {
  dataPoint: SleepDataPoint;
  endTime: Dayjs;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Suspense>
      <ResponsiveDialog
        open={open}
        onClose={onClose}
        title={`Sleep ending ${DateFormats.formatShortDateTime(endTime)}`}
        titleActions={
          <>
            <LogSourceInfoButton dataPoint={dataPoint} />
            <DeleteSleepLogButton dataPoint={dataPoint} onDeleted={onClose} />
            <SleepDetailsSettings />
          </>
        }
        fullWidth
        fullScreenPreferenceId="sleep"
      >
        <SleepDetailsDialogContent sleep={getSleepFromDataPoint(dataPoint)} />
      </ResponsiveDialog>
    </Suspense>
  );
}
