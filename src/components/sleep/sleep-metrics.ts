import dayjs from "dayjs";
import { useQueries } from "@tanstack/react-query";
import { groupBy, meanBy } from "es-toolkit";

import type {
  DataPoint,
  Sleep,
} from "@generated/orval/fetch/google-health-api/models";
import { buildDatapointsQuery } from "@/api/datapoints";
import { getSleepStartTime, getSleepEndTime } from "@/api/sleep/helpers";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export interface SleepMetricPoint {
  time: number;
  value: number;
}
export interface SleepMetricSeries {
  key: (typeof metrics)[number]["key"];
  label: string;
  unit: string;
  points: SleepMetricPoint[];
}

const metrics = [
  { key: "heartRate", type: "heart-rate", label: "Heart rate", unit: "bpm" },
  {
    key: "heartRateVariability",
    type: "heart-rate-variability",
    label: "Heart rate variability",
    unit: "ms",
  },
  {
    key: "oxygenSaturation",
    type: "oxygen-saturation",
    label: "Oxygen saturation",
    unit: "%",
  },
] as const;

export function toSleepMetricPoints(
  key: SleepMetricSeries["key"],
  data: DataPoint[],
  start: number,
  end: number,
): SleepMetricPoint[] {
  const samples = data.flatMap((point) => {
    const sample = point[key];
    const time = Date.parse(sample?.sampleTime?.physicalTime ?? "");
    const raw =
      key === "heartRate"
        ? point.heartRate?.beatsPerMinute
        : key === "heartRateVariability"
          ? point.heartRateVariability
              ?.rootMeanSquareOfSuccessiveDifferencesMilliseconds
          : point.oxygenSaturation?.percentage;
    const value = raw == null || raw === "" ? NaN : Number(raw);
    return Number.isFinite(time) &&
      Number.isFinite(value) &&
      time >= start &&
      time <= end
      ? [{ time, value }]
      : [];
  });

  // Bucket by physical time so a repeated local hour stays distinct.
  const buckets = groupBy(
    samples,
    ({ time }) => Math.floor(time / FIVE_MINUTES_MS) * FIVE_MINUTES_MS,
  );
  return Object.entries(buckets)
    .map(([time, bucket]) => ({
      time: Math.max(start, Number(time)),
      value: meanBy(bucket, (point) => point.value),
    }))
    .sort((a, b) => a.time - b.time);
}

export function useSleepMetrics(sleep: Sleep) {
  const start = dayjs(getSleepStartTime(sleep));
  const end = dayjs(getSleepEndTime(sleep));
  const hasValidRange = start.isValid() && end.isValid() && start.isBefore(end);
  const queries = useQueries({
    queries: hasValidRange
      ? metrics.map((metric) => buildDatapointsQuery(metric.type, start, end))
      : [],
  });
  return {
    loading: queries.some((query) => query.isPending),
    failed: queries.some((query) => query.isError),
    series: metrics
      .map((metric, index): SleepMetricSeries => ({
        key: metric.key,
        label: metric.label,
        unit: metric.unit,
        points: toSleepMetricPoints(
          metric.key,
          queries[index]?.data?.dataPoints ?? [],
          start.valueOf(),
          end.valueOf(),
        ),
      }))
      .filter((metric) => metric.points.length > 0),
  };
}
