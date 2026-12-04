import { renderHook } from "@testing-library/react";
import { useQueries } from "@tanstack/react-query";
import dayjs from "dayjs";

import { useCalendarStats } from "@/app/history/calendar/calendar-stats";
import type { CalendarStat } from "@/config/calendar-stats";

jest.mock("@tanstack/react-query", () => ({ useQueries: jest.fn() }));
jest.mock("@/api/datapoints", () => ({
  buildDailyRollupQuery: (type: string) => ({ queryKey: ["daily", type] }),
  buildRollupQuery: (type: string) => ({ queryKey: ["hourly", type] }),
}));
jest.mock("jotai", () => ({ useAtomValue: () => ({ clientOnlyGoals: [] }) }));
jest.mock("@/storage/goals", () => ({ clientOnlyGoalsAtom: {} }));
jest.mock("@/config/units", () => ({
  useUnits: () => ({
    localizedKilometers: (km: number) => km,
    localizedKilometersName: "km",
  }),
}));

it("uses daily steps and distance totals when hourly results are incomplete or missing", () => {
  const date = { year: 2026, month: 12, day: 2 };
  const stats: CalendarStat[] = [
    { dataType: "steps", secondaryDisplay: "spark" },
    { dataType: "distance", secondaryDisplay: "spark" },
  ];
  const queries = jest.mocked(useQueries);
  queries
    .mockReturnValueOnce([
      {
        data: {
          rollupDataPoints: [
            { civilStartTime: { date }, steps: { countSum: "800" } },
            {
              civilStartTime: { date: { ...date, day: 3 } },
              steps: { countSum: "500" },
            },
          ],
        },
      },
      {
        data: {
          rollupDataPoints: [
            {
              civilStartTime: { date },
              distance: { millimetersSum: 3_000_000 },
            },
          ],
        },
      },
    ])
    .mockReturnValueOnce([
      {
        data: {
          rollupDataPoints: [
            { startTime: "2026-12-02T09:00:00", steps: { countSum: "100" } },
            { startTime: "2026-12-03T09:00:00" },
          ],
        },
      },
      { isError: true },
    ]);

  const { result } = renderHook(() =>
    useCalendarStats(stats, dayjs("2026-12-01"), dayjs("2027-01-01")),
  );

  expect(queries).toHaveBeenCalledWith({
    queries: [
      { queryKey: ["daily", "steps"] },
      { queryKey: ["daily", "distance"] },
    ],
  });
  const [steps, distance] = result.current.byDay.get("2026-12-02") ?? [];
  expect(steps.text).toBe("800");
  expect(steps.hourly?.[9]).toBe(100);
  expect(distance.text).toBe("3 km");
  expect(distance.hourly).toBeUndefined();
  expect(result.current.byDay.get("2026-12-03")).toEqual([
    expect.objectContaining({ text: "500", hourly: undefined }),
  ]);
});
