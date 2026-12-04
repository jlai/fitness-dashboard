import dayjs, { type Dayjs } from "dayjs";
import { useQueries } from "@tanstack/react-query";
import { useAtomValue } from "jotai";

import {
  type DailyRollupDataPoint,
  type RollupDataPoint,
} from "@generated/orval/fetch/google-health-api/models";
import {
  DAILY_ROLLUP_PROPERTIES,
  buildDailyRollupQuery,
  buildRollupQuery,
} from "@/api/datapoints";
import {
  TIME_SERIES_CONFIGS,
  type TimeSeriesResource,
  type ActiveMinutesTimeSeriesValue,
  type ActiveZoneMinutesTimeSeriesValue,
} from "@/api/times-series";
import { formatAsDate } from "@/api/datetime";
import { kilometersFromDistanceGoal, useUnits } from "@/config/units";
import { clientOnlyGoalsAtom } from "@/storage/goals";
import {
  CALENDAR_STAT_GOAL_METRICS,
  supportsCalendarSpark,
  type CalendarStat,
  type CalendarStatDataType,
} from "@/config/calendar-stats";

export type CalendarStatValue = {
  dataType: CalendarStatDataType;
  text: string;
  goal?: { text: string; percentage: number };
  hourly?: number[];
};

export type CalendarGoal = { text: string; value: number };

const formatInteger = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});
const formatDistance = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});

// Keep persisted calendar data types compatible with the timeseries resource names.
const STAT_RESOURCES = {
  steps: "steps",
  distance: "distance",
  floors: "floors",
  "total-calories": "calories",
  "active-energy-burned": "active-calories",
  "active-minutes": "active-minutes",
  "active-zone-minutes": "active-zone-minutes",
} as const satisfies Record<CalendarStatDataType, TimeSeriesResource>;

function statTotal(
  type: CalendarStatDataType,
  point: DailyRollupDataPoint | RollupDataPoint,
) {
  if (!point[DAILY_ROLLUP_PROPERTIES[type]]) return undefined;
  const value = TIME_SERIES_CONFIGS[STAT_RESOURCES[type]].mapValue(
    point as never,
  );
  if (type === "active-minutes")
    return (value as ActiveMinutesTimeSeriesValue).activeMinutes;
  if (type === "active-zone-minutes")
    return (value as ActiveZoneMinutesTimeSeriesValue).activeZoneMinutes;
  return Number(value);
}

function hourlyTotalsByDay(
  dataType: CalendarStatDataType,
  points: RollupDataPoint[],
) {
  const byDay = new Map<string, number[]>();
  for (const point of points) {
    if (!point.startTime) continue;
    const time = dayjs(point.startTime);
    const total = Number(statTotal(dataType, point) ?? NaN);
    if (!time.isValid() || !Number.isFinite(total)) continue;

    const midnight = time.startOf("day");
    const key = formatAsDate(midnight);
    const hoursInDay = Math.ceil(
      midnight.add(1, "day").diff(midnight, "hour", true),
    );
    const hours = byDay.get(key) ?? Array<number>(hoursInDay).fill(0);
    const index = time.diff(midnight, "hour");
    hours[index] += total;
    byDay.set(key, hours);
  }
  return byDay;
}

export function useCalendarStats(
  stats: CalendarStat[],
  start: Dayjs,
  end: Dayjs,
) {
  const units = useUnits();
  const { clientOnlyGoals } = useAtomValue(clientOnlyGoalsAtom);
  const formatKilometers = (kilometers: number) =>
    `${formatDistance.format(units.localizedKilometers(kilometers))} ${units.localizedKilometersName}`;
  const goals = new Map<CalendarStatDataType, CalendarGoal>();
  for (const [dataType, metric] of Object.entries(CALENDAR_STAT_GOAL_METRICS)) {
    const goal = clientOnlyGoals.find(
      (entry) => entry.metric === metric && entry.period === "daily",
    );
    if (!goal || goal.value <= 0) continue;
    if (dataType === "distance") {
      const kilometers = kilometersFromDistanceGoal(goal.value, goal.unit);
      goals.set(dataType, {
        text: formatKilometers(kilometers),
        value: kilometers,
      });
    } else {
      goals.set(dataType as CalendarStatDataType, {
        text: formatInteger.format(goal.value),
        value: goal.value,
      });
    }
  }

  // Daily rollups are the source for totals in every mode. Hourly rollups
  // only supply spark bars and can be missing or incomplete.
  const dailyQueries = useQueries({
    queries: stats.map(({ dataType }) =>
      buildDailyRollupQuery(dataType, start, end),
    ),
  });
  const sparkTypes = stats.flatMap(({ dataType, secondaryDisplay }) =>
    secondaryDisplay === "spark" && supportsCalendarSpark(dataType)
      ? [dataType]
      : [],
  );
  const hourlyQueries = useQueries({
    queries: sparkTypes.map((dataType) =>
      buildRollupQuery(
        dataType,
        start.startOf("hour"),
        end.startOf("hour"),
        "3600s",
      ),
    ),
  });
  const hourlyByType = new Map(
    sparkTypes.map((type, index) => [
      type,
      hourlyTotalsByDay(
        type,
        hourlyQueries[index].data?.rollupDataPoints ?? [],
      ),
    ]),
  );
  const byDay = new Map<string, CalendarStatValue[]>();

  dailyQueries.forEach(({ data }, index) => {
    const { dataType, secondaryDisplay } = stats[index];
    const goal = secondaryDisplay === "goal" ? goals.get(dataType) : undefined;
    for (const point of data?.rollupDataPoints ?? []) {
      const date = point.civilStartTime?.date;
      const total = Number(statTotal(dataType, point) ?? NaN);
      if (!date?.year || !date.month || !date.day || !Number.isFinite(total))
        continue;

      const key = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
      const text =
        dataType === "distance"
          ? formatKilometers(total)
          : formatInteger.format(total);
      const values = byDay.get(key) ?? [];
      values.push({
        dataType,
        text,
        goal: goal
          ? { text: goal.text, percentage: (total / goal.value) * 100 }
          : undefined,
        hourly: supportsCalendarSpark(dataType)
          ? hourlyByType.get(dataType)?.get(key)
          : undefined,
      });
      byDay.set(key, values);
    }
  });

  return { byDay, goals, queries: [...dailyQueries, ...hourlyQueries] };
}
