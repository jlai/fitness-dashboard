import type { DailyRollupDataType } from "@/api/datapoints";
import type { GoalMetric } from "@/storage/goals";

export const DEFAULT_CALENDAR_PAGE_SETTINGS = {
  defaultView: "week" as "day" | "week" | "month",
  showSleep: true,
  showActivities: true,
  showOutsideMonth: true,
};

export type CalendarPageSettings = typeof DEFAULT_CALENDAR_PAGE_SETTINGS & {
  stats: CalendarStat[];
};

export const MAX_CALENDAR_STATS = 3;

export const CALENDAR_STAT_LABELS = {
  steps: "Steps",
  distance: "Distance",
  floors: "Floors",
  "total-calories": "Calories burned",
  "active-energy-burned": "Active calories",
  "active-minutes": "Active minutes",
  "active-zone-minutes": "Active Zone Minutes",
} as const satisfies Partial<Record<DailyRollupDataType, string>>;

export type CalendarStatDataType = keyof typeof CALENDAR_STAT_LABELS;

export const CALENDAR_STAT_SECONDARY_LABELS = {
  none: "None",
  goal: "Goal",
  spark: "Hourly chart",
} as const;

export const CALENDAR_STAT_GOAL_METRICS: Partial<
  Record<CalendarStatDataType, GoalMetric>
> = {
  steps: "steps",
  distance: "distance",
  floors: "floors",
  "total-calories": "caloriesOut",
  "active-minutes": "activeMinutes",
  "active-zone-minutes": "activeZoneMinutes",
};

export function supportsCalendarSpark(
  dataType: CalendarStatDataType,
): dataType is "steps" | "distance" | "floors" | "active-energy-burned" {
  return (
    dataType === "steps" ||
    dataType === "distance" ||
    dataType === "floors" ||
    dataType === "active-energy-burned"
  );
}

export type CalendarStat = {
  dataType: CalendarStatDataType;
  secondaryDisplay: keyof typeof CALENDAR_STAT_SECONDARY_LABELS;
};

export const DEFAULT_CALENDAR_STATS: CalendarStat[] = [
  { dataType: "steps", secondaryDisplay: "goal" },
  { dataType: "active-energy-burned", secondaryDisplay: "spark" },
];
