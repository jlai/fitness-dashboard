import { createStore } from "jotai";
import type { Sleep } from "@generated/orval/fetch/google-health-api/models";
import { periodsForStat, validateFlexGoal } from "@/flex-goals/engine";
import { FLEX_GOAL_STATS } from "@/flex-goals/stats";
import {
  DEFAULT_SLEEP_WINDOW,
  formatSleepWindowMinute,
  sleepDailyValues,
} from "@/flex-goals/sleep";
import { FEATURE_SLEEP_FLEX_GOALS } from "@/config/feature-flags";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalsAtom, saveFlexGoalAtom } from "@/storage/flex-goals";
import { featureFlagsAtom } from "@/storage/settings";
import { flexGoalSchema } from "@/storage/settings-storage/schemas";

function log(
  start = "2026-11-29T07:00:00Z",
  end = "2026-11-29T14:00:00Z",
  minutes = "400",
): Sleep {
  return {
    metadata: { mainSleep: true },
    summary: { minutesAsleep: minutes },
    interval: {
      startTime: start,
      endTime: end,
      startUtcOffset: "-28800s",
      endUtcOffset: "-28800s",
    },
  };
}
const expected = [{ date: "2026-11-29", value: 1 }];
const windowGoal = { sleepWindow: DEFAULT_SLEEP_WINDOW };

it("counts main logs on the local wake date with both filters omitted", () => {
  const sleep = log(undefined, "2026-11-30T01:15:00Z");
  expect(
    sleepDailyValues(
      [
        sleep,
        sleep,
        { ...sleep, metadata: { mainSleep: false } },
        { ...sleep, metadata: undefined },
      ],
      {},
    ),
  ).toEqual([{ date: "2026-11-29", value: 2 }]);
});

it("uses minutes asleep for the inclusive fractional hour minimum", () => {
  expect(
    sleepDailyValues(
      [log(undefined, undefined, "389"), log(undefined, undefined, "390")],
      { minSleepHours: 6.5 },
    ),
  ).toEqual(expected);
});

it("accepts the exact window endpoints and checks both ends on the same night", () => {
  expect(sleepDailyValues([log("2026-11-29T06:30:00Z")], windowGoal)).toEqual(
    expected,
  );
  expect(DEFAULT_SLEEP_WINDOW.map(formatSleepWindowMinute)).toEqual([
    "11:00 PM",
    "6:00 AM",
  ]);
  expect(
    sleepDailyValues(
      [
        log(),
        log("2026-11-29T07:00:01Z"),
        log(undefined, "2026-11-29T14:00:01Z"),
        log(undefined, "2026-11-30T14:00:00Z"),
      ],
      windowGoal,
    ),
  ).toEqual(expected);
  expect(
    sleepDailyValues([log()], { ...windowGoal, minSleepHours: 7 }),
  ).toEqual([]);
});

it("uses recorded civil times, including midnight, with a half-hour cutoff", () => {
  const sleep = log();
  sleep.interval = {
    ...sleep.interval,
    civilStartTime: { date: { year: 2026, month: 12, day: 1 } },
    civilEndTime: {
      date: { year: 2026, month: 12, day: 1 },
      time: { hours: 6, minutes: 30 },
    },
  };
  expect(sleepDailyValues([sleep], windowGoal)).toEqual([]);
  expect(sleepDailyValues([sleep], { sleepWindow: [360, 750] })).toEqual([
    { date: "2026-12-01", value: 1 },
  ]);
});

const goal: FlexGoal = {
  id: "sleep",
  stat: "sleep-logs",
  period: "weekly",
  measure: "total",
  direction: "atLeast",
  target: 5,
  minSleepHours: 6.5,
  ...windowGoal,
};

it("offers weekly and monthly qualifying sleep log totals", () => {
  expect(periodsForStat("sleep-logs")).toEqual(["weekly", "monthly"]);
  expect(FLEX_GOAL_STATS["sleep-logs"].totalLabel).toBe(
    "Qualifying sleep logs",
  );
  for (const period of ["weekly", "monthly"] as const) {
    expect(validateFlexGoal({ ...goal, period })).toEqual([]);
  }
  for (const period of ["daily", "timed"] as const) {
    expect(validateFlexGoal({ ...goal, period })).toContain(
      "Sleep log goals must be weekly or monthly",
    );
  }
});

it("retains criteria in storage and rejects invalid windows", () => {
  expect(flexGoalSchema.parse(goal)).toEqual(goal);
  expect(
    flexGoalSchema.parse({ ...goal, sleepWindow: [301, 721] }).sleepWindow,
  ).toEqual([301, 721]);
  for (const sleepWindow of [
    [300, 299],
    [300, 300],
    [300, 721.5],
    [-1081, 720],
    [300, 1801],
  ]) {
    expect(flexGoalSchema.safeParse({ ...goal, sleepWindow }).success).toBe(
      false,
    );
  }
});

it("hides saved sleep goals until the flag is enabled and preserves them across toggles", async () => {
  const store = createStore();
  await store.set(saveFlexGoalAtom, goal);
  expect(await store.get(flexGoalsAtom)).toEqual([]);
  await store.set(featureFlagsAtom, [FEATURE_SLEEP_FLEX_GOALS]);
  expect(await store.get(flexGoalsAtom)).toEqual([goal]);
  await store.set(featureFlagsAtom, []);
  expect(await store.get(flexGoalsAtom)).toEqual([]);
});

it("evaluates an afternoon bedtime on the first calendar day", () => {
  const window = { sleepWindow: [-180, 720] as [number, number] };
  expect(flexGoalSchema.parse({ ...goal, ...window }).sleepWindow).toEqual([
    -180, 720,
  ]);
  expect(
    sleepDailyValues(
      [log("2026-11-28T23:00:00Z"), log("2026-11-28T23:01:00Z")],
      window,
    ),
  ).toEqual(expected);
});
