"use client";

import { Checkbox, FormControlLabel } from "@mui/material";
import {
  BarChart,
  BarPlot,
  ChartsAxisHighlight,
  ChartsGrid,
  ChartsTooltip,
  ChartsXAxis,
  ChartsYAxis,
  ResponsiveChartContainer,
} from "@mui/x-charts";
import { useMemo } from "react";
import { Dayjs } from "dayjs";
import { useQuery } from "@tanstack/react-query";
import { dropWhile } from "es-toolkit";
import { buildActivityIntradayQuery } from "@/api/intraday";
import { physicalRangeForLocalDay } from "@/api/datetime";
import { DateFormats } from "@/utils/date-formats";
import { NumberFormats, FRACTION_DIGITS_2 } from "@/utils/number-formats";
import { aggregateByHour } from "@/components/charts/timeseries/aggregation";
import { HeaderBar } from "@/components/layout/rows";
import { useUnits } from "@/config/units";
import {
  IntradayIntervalSelect,
  type IntradayInterval,
} from "@/app/(dashboard)/tiles/day-stats/aggregation";

export function StepsIntradayChart({
  day,
  interval,
  setInterval,
  trim,
  setTrim,
}: {
  day: Dayjs;
  interval: IntradayInterval;
  setInterval: (value: IntradayInterval) => void;
  trim: boolean;
  setTrim: (value: boolean) => void;
}) {
  const { start: startTime, end: endTime } = physicalRangeForLocalDay(day);
  const { data } = useQuery(
    buildActivityIntradayQuery("steps", "15min", startTime, endTime),
  );

  const processedData = useMemo(() => {
    let processed = data;

    if (!data) {
      return data;
    }

    if (interval === "hour") {
      processed = aggregateByHour(data);
    }

    if (trim) {
      processed = processed && dropWhile(processed, (data) => !data.value);
    }

    return processed;
  }, [data, interval, trim]);

  return (
    <>
      <HeaderBar justifyContent="end">
        <FormControlLabel
          control={
            <Checkbox
              checked={trim}
              onChange={(event, checked) => setTrim(checked)}
            />
          }
          label="Skip start of day"
        />
        <IntradayIntervalSelect value={interval} onChange={setInterval} />
      </HeaderBar>
      <BarChart
        grid={{ horizontal: true }}
        height={300}
        loading={!data}
        dataset={processedData ?? []}
        xAxis={[
          {
            dataKey: "dateTime",
            scaleType: "band",
            valueFormatter: DateFormats.formatTime,
          },
        ]}
        yAxis={[{ label: "Steps" }]}
        series={[
          {
            dataKey: "value",
            label: "Steps",
            valueFormatter: (value) =>
              value || value === 0
                ? NumberFormats.FRACTION_DIGITS_0.format(value)
                : "",
          },
        ]}
      />
    </>
  );
}

export function DistanceIntradayChart({ day }: { day: Dayjs }) {
  const { start: startTime, end: endTime } = physicalRangeForLocalDay(day);

  const { localizedKilometers, localizedKilometersName } = useUnits();

  const { data } = useQuery(
    buildActivityIntradayQuery("distance", "15min", startTime, endTime),
  );

  const processedData = useMemo(
    () =>
      data
        ? aggregateByHour(data).map((entry) => ({
            ...entry,
            localizedValue: localizedKilometers(entry.value),
          }))
        : data,
    [data, localizedKilometers],
  );

  return (
    <div>
      <ResponsiveChartContainer
        height={300}
        dataset={processedData ?? []}
        xAxis={[
          {
            dataKey: "dateTime",
            scaleType: "band",
            valueFormatter: DateFormats.formatTime,
          },
        ]}
        yAxis={[
          {
            label: localizedKilometersName,
            valueFormatter: (value) => FRACTION_DIGITS_2.format(value),
          },
        ]}
        series={[
          {
            type: "bar",
            dataKey: "localizedValue",
            label: "Distance",
            valueFormatter: (value) =>
              value || value === 0
                ? `${FRACTION_DIGITS_2.format(
                    value,
                  )} ${localizedKilometersName}`
                : "",
          },
        ]}
      >
        <ChartsGrid horizontal />
        <BarPlot />
        <ChartsXAxis />
        <ChartsYAxis />
        <ChartsTooltip />
        <ChartsAxisHighlight />
      </ResponsiveChartContainer>
    </div>
  );
}
