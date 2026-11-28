import {
  cumulativeZoneMinutes,
  summarizeExercise,
  workoutDailyValues,
  type WorkoutSummary,
} from "@/flex-goals/stats";
import { flexGoalsStoredSchema } from "@/storage/settings-storage";

import type { ExerciseDataPoint } from "@/api/exercise/helpers";

describe("cumulativeZoneMinutes", () => {
  it("adds each zone's time to all higher zones", () => {
    expect(
      cumulativeZoneMinutes({
        lightTime: "600s",
        moderateTime: "300s",
        vigorousTime: "120s",
        peakTime: "60s",
      }),
    ).toEqual({
      lightTime: 18, // 10 + 5 + 2 + 1
      moderateTime: 8, // 5 + 2 + 1
      vigorousTime: 3, // 2 + 1
      peakTime: 1,
    });
  });

  it("treats missing zones as zero", () => {
    expect(cumulativeZoneMinutes({ moderateTime: "600s" })).toEqual({
      lightTime: 10,
      moderateTime: 10,
      vigorousTime: 0,
      peakTime: 0,
    });
  });

  it("is undefined without zone information", () => {
    expect(cumulativeZoneMinutes(undefined)).toBeUndefined();
    expect(cumulativeZoneMinutes({})).toBeUndefined();
  });
});

describe("summarizeExercise", () => {
  const dataPoint = (heartRateZoneDurations?: object) =>
    ({
      name: "users/me/dataTypes/exercise/dataPoints/abc",
      exercise: {
        activeDuration: "1800s",
        interval: {
          civilStartTime: { date: { year: 2026, month: 11, day: 23 } },
        },
        metricsSummary: { heartRateZoneDurations },
      },
    }) as unknown as ExerciseDataPoint;

  it("reads duration, date and cumulative zone minutes", () => {
    expect(
      summarizeExercise(dataPoint({ lightTime: "600s", moderateTime: "300s" })),
    ).toEqual({
      date: "2026-11-23",
      minutes: 30,
      zoneMinutes: {
        lightTime: 15,
        moderateTime: 5,
        vigorousTime: 0,
        peakTime: 0,
      },
    });
  });

  it("has no zone minutes without heart rate zone durations", () => {
    expect(summarizeExercise(dataPoint()).zoneMinutes).toBeUndefined();
  });
});

describe("workoutDailyValues with a heart rate zone basis", () => {
  const withZones = (
    date: string,
    minutes: number,
    zones?: Parameters<typeof cumulativeZoneMinutes>[0],
  ): WorkoutSummary => ({
    date,
    minutes,
    zoneMinutes: cumulativeZoneMinutes(zones),
  });

  const sessions = [
    // 10 min moderate or higher
    withZones("2026-11-23", 60, { lightTime: "1200s", moderateTime: "600s" }),
    // 3 min moderate or higher
    withZones("2026-11-23", 60, { lightTime: "1200s", vigorousTime: "180s" }),
    // No zone information
    withZones("2026-11-24", 60),
    // 12 min moderate or higher
    withZones("2026-11-24", 45, { peakTime: "720s" }),
  ];

  it("counts activities with enough time in the zone or higher", () => {
    expect(
      workoutDailyValues("exercises", sessions, 5, "moderateTime"),
    ).toEqual([
      { date: "2026-11-23", value: 1 },
      { date: "2026-11-24", value: 1 },
    ]);
  });

  it("includes higher zones when filtering by a lower one", () => {
    // 30 and 23 minutes light or higher; the peak-only activity has 12
    expect(workoutDailyValues("exercises", sessions, 20, "lightTime")).toEqual([
      { date: "2026-11-23", value: 2 },
    ]);
  });

  it("excludes activities without zone information even with no minimum", () => {
    expect(workoutDailyValues("exercises", sessions, 0, "lightTime")).toEqual([
      { date: "2026-11-23", value: 2 },
      { date: "2026-11-24", value: 1 },
    ]);
  });

  it("filters by peak time only", () => {
    expect(workoutDailyValues("exercises", sessions, 10, "peakTime")).toEqual([
      { date: "2026-11-24", value: 1 },
    ]);
  });

  it("uses duration by default, keeping activities without zones", () => {
    expect(workoutDailyValues("exercises", sessions, 50)).toEqual([
      { date: "2026-11-23", value: 2 },
      { date: "2026-11-24", value: 1 },
    ]);
  });

  it("doesn't apply the basis to activity minutes", () => {
    expect(
      workoutDailyValues("exercise-minutes", sessions, 0, "peakTime"),
    ).toEqual([
      { date: "2026-11-23", value: 120 },
      { date: "2026-11-24", value: 105 },
    ]);
  });
});

describe("minWorkoutBasis setting", () => {
  const goal = {
    id: "zone",
    stat: "exercises",
    period: "weekly",
    measure: "total",
    direction: "atLeast",
    target: 3,
    minWorkoutMinutes: 10,
  };

  const stored = (overrides: object) => ({
    data: { flexGoals: [{ ...goal, ...overrides }] },
    version: 1,
    updateTime: "2026-11-26T00:00:00.000Z",
  });

  it("accepts a heart rate zone basis", () => {
    expect(
      flexGoalsStoredSchema.safeParse(
        stored({ minWorkoutBasis: "moderateTime" }),
      ).success,
    ).toBe(true);
  });

  it("rejects an unknown basis", () => {
    expect(
      flexGoalsStoredSchema.safeParse(stored({ minWorkoutBasis: "bogus" }))
        .success,
    ).toBe(false);
  });
});
