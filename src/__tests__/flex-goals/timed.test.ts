import dayjs from "dayjs";

import {
  evaluateFlexGoal,
  isFlexGoalArchived,
  maxDaysInPeriod,
  timedGoalDaysLeft,
  timedGoalStatus,
  validateFlexGoal,
} from "@/flex-goals/engine";
import { workoutDailyValues } from "@/flex-goals/stats";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalsStoredSchema } from "@/storage/settings-storage";

// "Work out for 30 minutes three times by Friday"
const workoutGoal: FlexGoal = {
  id: "exercises",
  stat: "exercises",
  period: "timed",
  measure: "total",
  direction: "atLeast",
  target: 3,
  minWorkoutMinutes: 30,
  startDate: "2026-11-23",
  endDate: "2026-11-27",
};

const workouts = (minutes: Array<[string, number]>) =>
  minutes.map(([date, m]) => ({ date, minutes: m }));

describe("workoutDailyValues", () => {
  const sessions = workouts([
    ["2026-11-23", 45],
    ["2026-11-23", 20],
    ["2026-11-24", 30],
    ["2026-11-24", 35],
  ]);

  it("counts workouts at least the minimum length per day", () => {
    expect(workoutDailyValues("exercises", sessions, 30)).toEqual([
      { date: "2026-11-23", value: 1 },
      { date: "2026-11-24", value: 2 },
    ]);
  });

  it("sums workout minutes per day", () => {
    expect(workoutDailyValues("exercise-minutes", sessions)).toEqual([
      { date: "2026-11-23", value: 65 },
      { date: "2026-11-24", value: 65 },
    ]);
  });
});

describe("timed goals", () => {
  const values = workoutDailyValues(
    "exercises",
    workouts([
      ["2026-11-20", 60], // before the start date
      ["2026-11-23", 45],
      ["2026-11-25", 40],
    ]),
    30,
  );

  it("uses the goal's own date range regardless of the day", () => {
    const evaluation = evaluateFlexGoal(
      workoutGoal,
      values,
      dayjs("2026-11-25"),
      dayjs("2026-11-25"),
    );
    expect(evaluation.value).toBe(2);
    expect(evaluation.range.start.format("YYYY-MM-DD")).toBe("2026-11-23");
    expect(evaluation.daysElapsed).toBe(3);
    expect(evaluation.daysInPeriod).toBe(5);
  });

  it("stops counting at the deadline", () => {
    const evaluation = evaluateFlexGoal(
      workoutGoal,
      [...values, { date: "2026-11-28", value: 5 }],
      dayjs("2026-12-01"),
      dayjs("2026-12-01"),
    );
    expect(evaluation.value).toBe(2);
    expect(evaluation.daysElapsed).toBe(5);
  });

  it("reports upcoming, active, completed, and failed", () => {
    const status = (today: string, value: number) =>
      timedGoalStatus(
        workoutGoal,
        evaluateFlexGoal(
          workoutGoal,
          [{ date: "2026-11-24", value }],
          dayjs(today),
          dayjs(today),
        ),
        dayjs(today),
      );

    expect(status("2026-11-22", 0)).toBe("upcoming");
    expect(status("2026-11-25", 2)).toBe("active");
    // Completes as soon as the target is reached, before the deadline
    expect(status("2026-11-25", 3)).toBe("completed");
    expect(status("2026-11-27", 2)).toBe("active");
    expect(status("2026-11-28", 2)).toBe("failed");
  });

  it("only decides lower-is-better goals after the deadline", () => {
    const budget: FlexGoal = {
      ...workoutGoal,
      stat: "calories-in",
      direction: "atMost",
      target: 10000,
      minWorkoutMinutes: undefined,
    };
    const status = (today: string) =>
      timedGoalStatus(
        budget,
        evaluateFlexGoal(
          budget,
          [{ date: "2026-11-23", value: 2000 }],
          dayjs(today),
          dayjs(today),
        ),
        dayjs(today),
      );

    expect(status("2026-11-25")).toBe("active");
    expect(status("2026-11-28")).toBe("completed");
  });

  it("keeps a recorded resolution", () => {
    const resolved: FlexGoal = {
      ...workoutGoal,
      resolution: {
        status: "failed",
        level: "none",
        value: 1,
        resolvedAt: "2026-11-28T08:00:00.000Z",
      },
    };
    expect(timedGoalStatus(resolved, undefined, dayjs("2026-11-25"))).toBe(
      "failed",
    );
  });

  it("counts days left including today", () => {
    expect(timedGoalDaysLeft(workoutGoal, dayjs("2026-11-25"))).toBe(3);
    expect(timedGoalDaysLeft(workoutGoal, dayjs("2026-11-27"))).toBe(1);
    expect(timedGoalDaysLeft(workoutGoal, dayjs("2026-11-29"))).toBe(0);
  });

  it("allows day counts up to the length of the goal", () => {
    expect(maxDaysInPeriod(workoutGoal)).toBe(5);
    expect(
      validateFlexGoal({
        ...workoutGoal,
        stat: "active-zone-minutes",
        measure: "days",
        dailyTarget: 30,
        target: 6,
      }),
    ).toEqual(["Can't be more than 5 days"]);
  });

  it("validates dates", () => {
    expect(validateFlexGoal(workoutGoal)).toEqual([]);
    expect(
      validateFlexGoal({ ...workoutGoal, endDate: undefined }),
    ).toHaveLength(1);
    expect(validateFlexGoal({ ...workoutGoal, endDate: "2026-11-01" })).toEqual(
      ["The deadline can't be before the start date"],
    );
    expect(validateFlexGoal({ ...workoutGoal, endDate: "2027-06-01" })).toEqual(
      ["Timed goals can't be longer than 31 days"],
    );
  });

  it.each(["exercises", "exercise-minutes"] as const)(
    "limits timed %s goals to 31 inclusive days",
    (stat) => {
      const goal = { ...workoutGoal, stat, startDate: "2026-12-01" };
      expect(validateFlexGoal({ ...goal, endDate: "2026-12-31" })).toEqual([]);
      expect(validateFlexGoal({ ...goal, endDate: "2027-01-01" })).toEqual([
        "Timed goals can't be longer than 31 days",
      ]);
    },
  );

  it.each([
    "steps",
    "distance",
    "floors",
    "active-calories-burned",
    "calories-in",
    "active-zone-minutes",
    "water",
  ] as const)("keeps the 180-day limit for timed %s goals", (stat) => {
    const start = dayjs("2026-12-01");
    const goal: FlexGoal = {
      ...workoutGoal,
      stat,
      measure: "average",
      startDate: start.format("YYYY-MM-DD"),
    };
    expect(
      validateFlexGoal({
        ...goal,
        endDate: start.add(179, "day").format("YYYY-MM-DD"),
      }),
    ).toEqual([]);
    expect(
      validateFlexGoal({
        ...goal,
        endDate: start.add(180, "day").format("YYYY-MM-DD"),
      }),
    ).toEqual(["Timed goals can't be longer than 180 days"]);
  });
});

describe("isFlexGoalArchived", () => {
  const resolvedAt = "2026-11-25T12:00:00.000Z";
  const withResolution = (seenAt?: string): FlexGoal => ({
    ...workoutGoal,
    resolution: {
      status: "completed",
      level: "target",
      value: 3,
      resolvedAt,
      seenAt,
    },
  });

  it("archives a day after finishing, once seen", () => {
    const seen = withResolution("2026-11-25T12:00:00.000Z");
    expect(isFlexGoalArchived(seen, dayjs("2026-11-26T11:00:00.000Z"))).toBe(
      false,
    );
    expect(isFlexGoalArchived(seen, dayjs("2026-11-26T12:00:00.000Z"))).toBe(
      true,
    );
  });

  it("stays visible until seen on the dashboard", () => {
    expect(
      isFlexGoalArchived(withResolution(), dayjs("2026-12-25T12:00:00.000Z")),
    ).toBe(false);
  });

  it("never archives unfinished goals", () => {
    expect(isFlexGoalArchived(workoutGoal, dayjs("2027-01-01"))).toBe(false);
  });
});

describe("flexGoalsStoredSchema with timed goals", () => {
  it("accepts timed goals with a resolution", () => {
    const result = flexGoalsStoredSchema.safeParse({
      data: {
        flexGoals: [
          {
            ...workoutGoal,
            resolution: {
              status: "completed",
              level: "target",
              value: 3,
              resolvedAt: "2026-11-25T12:00:00.000Z",
              seenAt: "2026-11-25T12:00:00.000Z",
            },
          },
        ],
      },
      version: 1,
      updateTime: "2026-11-26T00:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects malformed dates", () => {
    const result = flexGoalsStoredSchema.safeParse({
      data: { flexGoals: [{ ...workoutGoal, endDate: "Friday" }] },
      version: 1,
      updateTime: "2026-11-26T00:00:00.000Z",
    });
    expect(result.success).toBe(false);
  });
});
