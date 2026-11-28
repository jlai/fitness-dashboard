import dayjs from "dayjs";

import { evaluateFlexGoal } from "@/flex-goals/engine";
import {
  convertGoalValue,
  preferredGoalUnit,
  toCanonicalGoal,
} from "@/flex-goals/goal-units";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalsStoredSchema } from "@/storage/settings-storage";

const runGoal: FlexGoal = {
  id: "run",
  stat: "distance",
  period: "daily",
  measure: "total",
  direction: "atLeast",
  unit: "mi",
  minimum: 1,
  target: 3,
  stretch: 5,
};

describe("goal units", () => {
  it("converts between units, leaving same-unit values untouched", () => {
    expect(convertGoalValue(3.1, "mi", "mi")).toBe(3.1);
    expect(convertGoalValue(1, "mi", undefined)).toBeCloseTo(1.60934, 4);
    expect(convertGoalValue(8, "fl-oz", "cup")).toBeCloseTo(1, 5);
  });

  it("picks the preferred unit by stat", () => {
    const prefs = { distanceUnit: "x", waterUnit: "y" };
    expect(preferredGoalUnit("steps", prefs)).toBeUndefined();
    expect(preferredGoalUnit("distance", prefs)).toBe("km");
    expect(preferredGoalUnit("water", prefs)).toBe("ml");
  });

  it("converts to canonical units only for comparing", () => {
    const canonical = toCanonicalGoal(runGoal);
    expect(canonical.unit).toBeUndefined();
    expect(canonical.target).toBeCloseTo(4.828, 2);
    expect(runGoal.target).toBe(3);

    const day = dayjs("2026-11-25");
    const evaluation = evaluateFlexGoal(
      runGoal,
      [{ date: "2026-11-25", value: 4.9 }],
      day,
      day,
    );
    expect(evaluation.level).toBe("target");
  });

  it("only converts the daily target of day-count goals", () => {
    const goal: FlexGoal = {
      ...runGoal,
      period: "weekly",
      measure: "days",
      dailyTarget: 3,
      minimum: undefined,
      target: 4,
      stretch: undefined,
    };
    const canonical = toCanonicalGoal(goal);
    expect(canonical.target).toBe(4);
    expect(canonical.dailyTarget).toBeCloseTo(4.828, 2);
  });

  it("is accepted by the stored schema", () => {
    const result = flexGoalsStoredSchema.safeParse({
      data: { flexGoals: [runGoal] },
      version: 1,
      updateTime: "2026-11-26T00:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});
