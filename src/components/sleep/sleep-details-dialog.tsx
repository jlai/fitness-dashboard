import {
  Alert,
  DialogContent,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { useAtomValue } from "jotai";

import type { Sleep } from "@generated/orval/fetch/google-health-api/models";

import {
  getSleepEndTime,
  getSleepMinutesAsleep,
  getSleepStartTime,
  hasStageData,
} from "@/api/sleep/helpers";
import { formatMinutes } from "@/utils/duration-formats";
import { DateFormats } from "@/utils/date-formats";
import { sleepDetailsAtom } from "@/storage/settings";

import { Hypnogram } from "./hypnogram";
import { SleepLevelSummaryChart } from "./sleep-levels-summary";
import { useSleepMetrics } from "./sleep-metrics";

interface SleepDetailsDialogContentProps {
  sleep: Sleep;
}

export default function SleepDetailsDialogContent({
  sleep,
}: SleepDetailsDialogContentProps) {
  const startDay = dayjs(getSleepStartTime(sleep));
  const endDay = dayjs(getSleepEndTime(sleep));
  const hasLevels = hasStageData(sleep);
  const metrics = useSleepMetrics(sleep);
  const { hideDetailedGraphs } = useAtomValue(sleepDetailsAtom);
  const visibleSeries = hideDetailedGraphs ? [] : metrics.series;

  if (metrics.loading) {
    return (
      <DialogContent>
        <LinearProgress aria-label="Loading sleep details" />
      </DialogContent>
    );
  }

  return (
    <>
      <DialogContent>
        {metrics.failed && (
          <Alert severity="warning">
            Some sleep metrics could not be loaded. Please try reopening the
            dialog.
          </Alert>
        )}
        <Stack direction="column">
          <div className="mb-8 text-center">
            <Typography variant="h6">
              <Stack direction="row" columnGap={4} justifyContent="center">
                <span>Sleep: {DateFormats.TIME.format(startDay.toDate())}</span>
                <span>Wake: {DateFormats.TIME.format(endDay.toDate())}</span>
                <span>
                  Duration: {formatMinutes(getSleepMinutesAsleep(sleep))}
                </span>
              </Stack>
            </Typography>
          </div>
          {(hasLevels || visibleSeries.length > 0) && (
            <>
              <div className="w-full mb-8">
                <Hypnogram height={300} sleep={sleep} metrics={visibleSeries} />
              </div>
              {hasLevels && (
                <div className="max-w-[400px] h-[200px]">
                  <SleepLevelSummaryChart sleep={sleep} />
                </div>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
    </>
  );
}
