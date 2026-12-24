import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";

import { NumberFormats } from "@/utils/number-formats";
import { getGoalsAtom } from "@/storage/goals";

import { ChartSeriesConfig } from "./series-config";
import { StackedBarChart } from "./mui-renderer";
import { TimeSeriesDatum, useTimeSeriesQuery } from "./data";
import { useAggregation } from "./aggregation";
import { useTimeSeriesChartConfig } from "./context";

import { CARDIO_COLOR, FAT_BURN_COLOR, PEAK_COLOR } from "@/config/heart-rate";

type ActiveZoneMinutesDatum = TimeSeriesDatum & {
  value: {
    fatBurnActiveZoneMinutes: number;
    cardioActiveZoneMinutes: number;
    peakActiveZoneMinutes: number;
  };
};

const AZM_SERIES_CONFIGS: Array<ChartSeriesConfig<ActiveZoneMinutesDatum>> = [
  {
    id: "fat-burn",
    label: "Fat burn",
    yAccessor: (d) => d.value.fatBurnActiveZoneMinutes,
    numberFormat: NumberFormats.FRACTION_DIGITS_0.format,
    unit: "mins",
    color: FAT_BURN_COLOR,
  },
  {
    id: "cardio",
    label: "Cardio",
    yAccessor: (d) => d.value.cardioActiveZoneMinutes,
    numberFormat: NumberFormats.FRACTION_DIGITS_0.format,
    unit: "mins",
    color: CARDIO_COLOR,
  },
  {
    id: "peak",
    label: "Peak",
    yAccessor: (d) => d.value.peakActiveZoneMinutes,
    numberFormat: NumberFormats.FRACTION_DIGITS_0.format,
    unit: "mins",
    color: PEAK_COLOR,
  },
];

export function ActiveZoneMinutesChart() {
  const { showGoals } = useTimeSeriesChartConfig();
  const activeZoneMinutesGoal = useAtomValue(
    getGoalsAtom("activeZoneMinutes", "daily"),
  );
  const { data } = useQuery(
    useTimeSeriesQuery<ActiveZoneMinutesDatum>("active-zone-minutes"),
  );

  const props = useAggregation(data, AZM_SERIES_CONFIGS);

  const azmGoal =
    showGoals &&
    activeZoneMinutesGoal != null &&
    Number.isFinite(activeZoneMinutesGoal.value)
      ? activeZoneMinutesGoal.value
      : undefined;

  return (
    <StackedBarChart
      {...props}
      referenceLine={
        azmGoal != null
          ? {
              label: `Goal: ${NumberFormats.FRACTION_DIGITS_0.format(
                azmGoal,
              )} zone mins`,
              value: azmGoal,
            }
          : undefined
      }
    />
  );
}
