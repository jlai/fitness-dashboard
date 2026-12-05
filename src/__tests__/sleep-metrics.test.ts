import { renderHook } from "@testing-library/react";
import { useQueries } from "@tanstack/react-query";

import {
  toSleepMetricPoints,
  useSleepMetrics,
} from "@/components/sleep/sleep-metrics";

jest.mock("@tanstack/react-query", () => ({ useQueries: jest.fn() }));
jest.mock("@/api/datapoints", () => ({
  buildDatapointsQuery: jest.fn(() => ({})),
}));

const start = Date.parse("2026-12-01T23:00:00Z");
const end = Date.parse("2026-12-02T07:00:00Z");

test.each(["heartRate", "heartRateVariability", "oxygenSaturation"] as const)(
  "averages %s into five-minute points within the sleep range",
  (key) => {
    const sleepStart = Date.parse("2026-12-02T00:02:00Z");
    const samples = [
      ["2026-12-02T00:01:00Z", 100],
      ["2026-12-02T00:02:30Z", 60],
      ["2026-12-02T00:04:59Z", 70],
      ["2026-12-02T00:05:00Z", 80],
      ["2026-12-02T00:16:00Z", 90],
    ].map(([time, value]) => {
      const sampleTime = { physicalTime: String(time) };
      return {
        heartRate: { sampleTime, beatsPerMinute: String(value) },
        heartRateVariability: {
          sampleTime,
          rootMeanSquareOfSuccessiveDifferencesMilliseconds: Number(value),
        },
        oxygenSaturation: { sampleTime, percentage: Number(value) },
      };
    });
    expect(toSleepMetricPoints(key, samples, sleepStart, end)).toEqual([
      { time: sleepStart, value: 60 },
      { time: Date.parse("2026-12-02T00:02:30Z"), value: 60 },
      { time: Date.parse("2026-12-02T00:04:59Z"), value: 70 },
      { time: Date.parse("2026-12-02T00:05:00Z"), value: 80 },
      { time: Date.parse("2026-12-02T00:16:00Z"), value: 90 },
    ]);
  },
);

test("aligns samples by physical time across midnight and offsets, filtering invalid and outside samples", () => {
  const samples = [
    ["2026-12-02T01:00:00Z", "65"],
    ["2026-12-01T16:00:00-08:00", "60"],
    ["2026-12-01T22:00:00Z", "80"],
    ["2026-12-02T08:00:00Z", "90"],
    ["invalid", "70"],
    ["2026-12-02T02:00:00Z", ""],
  ].map(([physicalTime, beatsPerMinute]) => ({
    heartRate: { sampleTime: { physicalTime }, beatsPerMinute },
  }));
  expect(toSleepMetricPoints("heartRate", samples, start, end)).toEqual([
    { time: Date.parse("2026-12-02T00:00:00Z"), value: 60 },
    { time: Date.parse("2026-12-02T01:00:00Z"), value: 65 },
  ]);
});

test("requests all three metrics, waits for them, and omits empty series", () => {
  const complete = {
    isPending: false,
    isError: false,
    data: { dataPoints: [] },
  };
  jest
    .mocked(useQueries)
    .mockReturnValue([complete, { isPending: true }, complete] as never);
  const { result, rerender } = renderHook(() =>
    useSleepMetrics({
      interval: {
        startTime: new Date(start).toISOString(),
        endTime: new Date(end).toISOString(),
      },
    }),
  );
  expect(result.current.loading).toBe(true);
  expect(useQueries).toHaveBeenCalledWith({ queries: [{}, {}, {}] });
  jest
    .mocked(useQueries)
    .mockReturnValue([complete, complete, complete] as never);
  rerender();
  expect(result.current.loading).toBe(false);
  expect(result.current.series).toEqual([]);
});
