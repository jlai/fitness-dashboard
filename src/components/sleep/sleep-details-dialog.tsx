import {
  Alert,
  Box,
  DialogContent,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { useAtomValue } from "jotai";

import type { Sleep } from "@generated/orval/fetch/google-health-api/models";

import {
  getSleepEfficiency,
  getSleepEndTime,
  getSleepMinutesAsleep,
  getSleepStartTime,
  hasStageData,
} from "@/api/sleep/helpers";
import { formatMinutes } from "@/utils/duration-formats";
import { DateFormats } from "@/utils/date-formats";
import { NumberFormats } from "@/utils/number-formats";
import { sleepDetailsAtom } from "@/storage/settings";

import { Hypnogram } from "./hypnogram";
import { SleepLevelSummaryChart } from "./sleep-levels-summary";
import { useSleepMetrics } from "./sleep-metrics";

function SleepDetailsTable({ sleep }: { sleep: Sleep }) {
  const efficiency = getSleepEfficiency(sleep);

  return (
    <Table size="small" aria-label="Sleep details" sx={{ width: "auto" }}>
      <TableBody>
        <TableRow>
          <TableCell component="th" scope="row">
            <Tooltip title="Time asleep / time in bed" describeChild>
              <span tabIndex={0}>Sleep efficiency</span>
            </Tooltip>
          </TableCell>
          <TableCell>
            {efficiency === undefined
              ? "Unavailable"
              : NumberFormats.PERCENT_FRACTION_DIGITS_0.format(efficiency)}
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

export default function SleepDetailsDialogContent({ sleep }: { sleep: Sleep }) {
  const startDay = dayjs(getSleepStartTime(sleep));
  const endDay = dayjs(getSleepEndTime(sleep));
  const hasLevels = hasStageData(sleep);
  const { hideDetailedGraphs } = useAtomValue(sleepDetailsAtom);
  const metrics = useSleepMetrics(sleep);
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
            <div className="w-full mb-8">
              <Hypnogram height={300} sleep={sleep} metrics={visibleSeries} />
            </div>
          )}
          <Stack
            direction={{ xs: "column", md: "row" }}
            gap={2}
            alignItems="flex-start"
          >
            {hasLevels && (
              <Box sx={{ width: "100%", maxWidth: 400, height: 200 }}>
                <SleepLevelSummaryChart sleep={sleep} />
              </Box>
            )}
            <SleepDetailsTable sleep={sleep} />
          </Stack>
        </Stack>
      </DialogContent>
    </>
  );
}
