import type { Serving } from "@generated/orval/fetch/google-health-api/models";
import { z } from "zod";

import "@/config/zod";

import type { FoodTemplate } from "@/api/nutrition/food-templates";
import type { NutritionMacroGoals } from "@/api/nutrition/types";
import {
  CALENDAR_STAT_LABELS,
  CALENDAR_STAT_GOAL_METRICS,
  MAX_CALENDAR_STATS,
  supportsCalendarSpark,
  type CalendarStatDataType,
  type CalendarPageSettings,
} from "@/config/calendar-stats";
import type {
  DistanceUnitSystem,
  SwimUnitSystem,
  TemperatureUnitSystem,
  WaterUnitSystem,
  WeightUnitSystem,
} from "@/api/user";
import type { UserTile } from "@/storage/tiles";
import {
  FLEX_GOAL_DIRECTIONS,
  FLEX_GOAL_MEASURES,
  FLEX_GOAL_MIN_TIME_BASES,
  FLEX_GOAL_PERIODS,
  FLEX_GOAL_STAT_IDS,
  SLEEP_WINDOW_MIN,
  SLEEP_WINDOW_MAX,
  FLEX_GOAL_UNITS,
  type FlexGoal,
  type FlexGoalsData,
} from "@/flex-goals/types";

import type { StoredData } from "./types";

export type GoalPeriod = "daily" | "weekly" | "target";

export interface ClientGoal {
  metric: string;
  period: GoalPeriod;
  value: number;
  unit: string;
}

export interface ClientOnlyMealFood {
  food: string;
  cachedDisplayName?: string;
  serving: Serving;
}

export interface ClientOnlyMeal {
  id: string;
  name: string;
  description: string;
  foods: Array<ClientOnlyMealFood>;
}

/** Wrap a data schema in the StoredData envelope. */
export function storedDataSchema<T extends z.ZodType>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    version: z.number().finite(),
    updateTime: z.string(),
  });
}

export const userTileSchema = z.object({
  id: z.string(),
  type: z.string(),
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number(),
  h: z.number(),
  settings: z.unknown().optional(),
}) as z.ZodType<UserTile>;

export const dashboardSchema = z.object({
  id: z.string(),
  name: z.string(),
  tiles: z.array(userTileSchema),
});

export type Dashboard = {
  id: string;
  name: string;
  tiles: UserTile[];
};

export type DashboardsData = {
  dashboards: Dashboard[];
};

export const dashboardsDataSchema = z.object({
  dashboards: z.array(dashboardSchema),
}) as z.ZodType<DashboardsData>;

export const clientGoalSchema = z.object({
  metric: z.string(),
  period: z.enum(["daily", "weekly", "target"]),
  value: z.number(),
  unit: z.string(),
}) as z.ZodType<ClientGoal>;

export type ClientOnlyGoalsData = {
  clientOnlyGoals: ClientGoal[];
};

export const clientOnlyGoalsDataSchema = z.object({
  clientOnlyGoals: z.array(clientGoalSchema),
}) as z.ZodType<ClientOnlyGoalsData>;

export const mealServingSchema = z
  .object({
    amount: z.number().optional(),
    foodMeasurementUnit: z.string().optional(),
    foodMeasurementUnitDisplayName: z.string().optional(),
  })
  .passthrough();

export const clientOnlyMealFoodSchema = z
  .object({
    food: z
      .string()
      .regex(
        /^(users\/me\/dataTypes\/food\/dataPoints\/[a-z0-9-]{1,63}|foodTemplate:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i,
      ),
    serving: mealServingSchema,
  })
  .passthrough();

export const clientOnlyMealSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  foods: z.array(clientOnlyMealFoodSchema),
}) as z.ZodType<ClientOnlyMeal>;

export type MealsData = {
  meals: ClientOnlyMeal[];
};

export const mealsDataSchema = z.object({
  meals: z.array(clientOnlyMealSchema),
}) as z.ZodType<MealsData>;

/** Pragmatic FoodDataPoint schema — keyed by resource `name`. */
export const foodTemplateSchema = z
  .object({
    id: z.uuid(),
    food: z.unknown(),
    customFood: z
      .string()
      .regex(/^users\/me\/dataTypes\/food\/dataPoints\/[a-z0-9-]{1,63}$/)
      .optional(),
  })
  .strict() as z.ZodType<FoodTemplate>;

/** @deprecated Use foodTemplateSchema. */
export const foodDataPointSchema = foodTemplateSchema;
export type { FoodTemplate } from "@/api/nutrition/food-templates";

export type ClientOnlyFoodsData = {
  clientOnlyFoods: FoodTemplate[];
};

export const clientOnlyFoodsDataSchema = z.object({
  clientOnlyFoods: z.array(foodDataPointSchema),
}) as z.ZodType<ClientOnlyFoodsData>;

export const clientOnlyFavoriteFoodSchema = z
  .object({
    food: z
      .string()
      .regex(
        /^(users\/me\/dataTypes\/food\/dataPoints\/[a-z0-9-]{1,63}|foodTemplate:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i,
      ),
  })
  .passthrough();

export type ClientOnlyFavoriteFood = z.infer<
  typeof clientOnlyFavoriteFoodSchema
>;
export type ClientOnlyFavoriteFoodsData = {
  clientOnlyFavoriteFoods: ClientOnlyFavoriteFood[];
};

export const clientOnlyFavoriteFoodsDataSchema = z.object({
  clientOnlyFavoriteFoods: z.array(clientOnlyFavoriteFoodSchema),
});

export const nutritionMacroGoalsSchema = z.object({
  calories: z.number(),
  sodium: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fiber: z.number(),
  fat: z.number(),
}) as z.ZodType<NutritionMacroGoals>;

export type SettingsPrefs = {
  sleepDetails?: {
    hideDetailedGraphs?: boolean;
  };
  featureFlags?: string[];
  weightUnit?: WeightUnitSystem;
  waterUnit?: WaterUnitSystem;
  distanceUnit?: DistanceUnitSystem;
  swimUnit?: SwimUnitSystem;
  temperatureUnit?: TemperatureUnitSystem;
  foodLogTotalsPosition?: "top" | "bottom" | "both";
  foodLogGoalsPosition?: "hidden" | "top" | "bottom" | "both";
  macroGoals?: NutritionMacroGoals;
  calendarPage?: CalendarPageSettings;
  showNutritionLabel?: boolean;
  useNutritionGoalsForLabel?: boolean;
  foodLogShowCopyIndividualButton?: boolean;
  presetMealClockTimes?: {
    enabled: boolean;
    times: Record<string, string>;
  };
  mapStyle?: string;
  increasedTileLimits?: boolean;
  clockHourCycle?: Intl.DateTimeFormatOptions["hourCycle"];
  dateFormatPattern?: string;
  numberFormatPattern?: string;
  /** ISO timestamp of the last WHATS_NEW_UPDATED value the user has seen. */
  whatsNewSeen?: string;
  /** `#rrggbb` page background. With a background image, the content area color. */
  backgroundColor?: string;
  /** With a background image, show it through the content area on the dashboard or on all pages. */
  backgroundTransparentCenter?: "dashboard" | "all";
  /** Id of an image from the configured background images file. */
  backgroundImage?: string;
  /** Background image blur in px (0-20). */
  backgroundImageBlur?: number;
  /** White overlay on the background image, percent (0-100). */
  backgroundImageLighten?: number;
  /** Background image grayscale percent (0-100). */
  backgroundImageGrayscale?: number;
  /** Background image sepia percent (0-100). */
  backgroundImageSepia?: number;
};

export const settingsPrefsSchema = z
  .object({
    sleepDetails: z
      .object({
        hideDetailedGraphs: z.boolean().optional(),
      })
      .optional(),
    featureFlags: z.array(z.string()).optional(),
    weightUnit: z.string().optional(),
    waterUnit: z.string().optional(),
    distanceUnit: z.string().optional(),
    swimUnit: z.string().optional(),
    temperatureUnit: z.string().optional(),
    foodLogTotalsPosition: z.enum(["top", "bottom", "both"]).optional(),
    foodLogGoalsPosition: z
      .enum(["hidden", "top", "bottom", "both"])
      .optional(),
    macroGoals: nutritionMacroGoalsSchema.optional(),
    calendarPage: z
      .object({
        defaultView: z.enum(["day", "week", "month"]).optional(),
        showSleep: z.boolean().optional(),
        showActivities: z.boolean().optional(),
        showOutsideMonth: z.boolean().optional(),
        stats: z
          .array(
            z
              .object({
                dataType: z.enum(
                  Object.keys(CALENDAR_STAT_LABELS) as CalendarStatDataType[],
                ),
                secondaryDisplay: z.enum(["none", "goal", "spark"]),
              })
              .refine(({ dataType, secondaryDisplay }) => {
                if (secondaryDisplay === "goal")
                  return CALENDAR_STAT_GOAL_METRICS[dataType] !== undefined;
                if (secondaryDisplay === "spark")
                  return supportsCalendarSpark(dataType);
                return true;
              }),
          )
          .max(MAX_CALENDAR_STATS)
          .refine(
            (stats) =>
              new Set(stats.map(({ dataType }) => dataType)).size ===
              stats.length,
          ),
      })
      .passthrough()
      .optional(),
    showNutritionLabel: z.boolean().optional(),
    useNutritionGoalsForLabel: z.boolean().optional(),
    foodLogShowCopyIndividualButton: z.boolean().optional(),
    presetMealClockTimes: z
      .object({
        enabled: z.boolean(),
        times: z.record(z.string(), z.string()),
      })
      .optional(),
    mapStyle: z.string().optional(),
    increasedTileLimits: z.boolean().optional(),
    clockHourCycle: z.enum(["h11", "h12", "h23", "h24"]).optional(),
    dateFormatPattern: z.string().optional(),
    numberFormatPattern: z.string().optional(),
    whatsNewSeen: z.string().optional(),
    // "transparent" was previously accepted; it is now ignored but still valid.
    backgroundColor: z
      .string()
      .regex(/^(#[0-9a-f]{6}|transparent)$/i)
      .optional(),
    backgroundTransparentCenter: z.enum(["dashboard", "all"]).optional(),
    backgroundImage: z
      .string()
      .regex(/^[a-z0-9-]{1,63}$/)
      .optional(),
    backgroundImageBlur: z.number().min(0).max(20).optional(),
    backgroundImageLighten: z.number().min(0).max(100).optional(),
    backgroundImageGrayscale: z.number().min(0).max(100).optional(),
    backgroundImageSepia: z.number().min(0).max(100).optional(),
  })
  .passthrough() as z.ZodType<SettingsPrefs>;

export type SettingsData = {
  settings: SettingsPrefs;
};

export const settingsDataSchema = z.object({
  settings: settingsPrefsSchema,
}) as z.ZodType<SettingsData>;

const goalValueSchema = z.number().finite().nonnegative();

const goalDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const sleepWindowMinute = z
  .number()
  .int()
  .min(SLEEP_WINDOW_MIN)
  .max(SLEEP_WINDOW_MAX);

export const flexGoalSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  name: z.string().max(100).optional(),
  stat: z.enum(FLEX_GOAL_STAT_IDS),
  period: z.enum(FLEX_GOAL_PERIODS),
  measure: z.enum(FLEX_GOAL_MEASURES),
  direction: z.enum(FLEX_GOAL_DIRECTIONS),
  dailyTarget: goalValueSchema.optional(),
  unit: z.enum(FLEX_GOAL_UNITS).optional(),
  minimum: goalValueSchema.optional(),
  target: goalValueSchema,
  stretch: goalValueSchema.optional(),
  startDate: goalDateSchema.optional(),
  endDate: goalDateSchema.optional(),
  minSleepHours: goalValueSchema.optional(),
  sleepWindow: z
    .tuple([sleepWindowMinute, sleepWindowMinute])
    .refine(([start, end]) => start < end)
    .optional(),
  minWorkoutMinutes: goalValueSchema.optional(),
  minWorkoutBasis: z.enum(FLEX_GOAL_MIN_TIME_BASES).optional(),
  resolution: z
    .object({
      status: z.enum(["completed", "failed"]),
      level: z.enum(["none", "minimum", "target", "stretch"]),
      value: z.number().finite(),
      resolvedAt: z.iso.datetime(),
      seenAt: z.iso.datetime().optional(),
    })
    .optional(),
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
}) as z.ZodType<FlexGoal>;

export type { FlexGoal, FlexGoalsData };

export const flexGoalsDataSchema = z.object({
  flexGoals: z.array(flexGoalSchema),
}) as z.ZodType<FlexGoalsData>;

/** A day's jigsaw puzzle for a tile; see PuzzleRecord in the puzzle tile. */
export type StoredPuzzle = {
  /** `${tileId}:${date}` */
  id: string;
  date: string;
  imageUrl: string;
  numPieces: number;
  weekly?: boolean;
  allowRotation?: boolean;
  unlockedFraction?: number;
  saved?: string;
  solved?: boolean;
  /** ISO time of the last user-initiated change; absent if never touched. */
  updateTime?: string;
};

export const puzzleSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,100}:\d{4}-\d{2}-\d{2}$/),
  date: goalDateSchema,
  imageUrl: z.string().max(2048),
  numPieces: z.number().int().min(1).max(1000),
  weekly: z.boolean().optional(),
  allowRotation: z.boolean().optional(),
  unlockedFraction: z.number().min(0).max(1).optional(),
  saved: z.string().max(1_000_000).optional(),
  solved: z.boolean().optional(),
  updateTime: z.iso.datetime().optional(),
}) as z.ZodType<StoredPuzzle>;

export type PuzzlesData = {
  puzzles: StoredPuzzle[];
  /** Every date on which a puzzle has been completed, retained indefinitely. */
  completedPuzzleDates?: string[];
};

export const puzzlesDataSchema = z.object({
  puzzles: z.array(puzzleSchema),
  completedPuzzleDates: z.array(goalDateSchema).optional(),
}) as z.ZodType<PuzzlesData>;

export const dashboardsStoredSchema = storedDataSchema(
  dashboardsDataSchema.refine(({ dashboards }) =>
    dashboards.every(
      (dashboard) => dashboard.name !== "Main" || dashboard.id === "main",
    ),
  ),
);
export const clientOnlyGoalsStoredSchema = storedDataSchema(
  clientOnlyGoalsDataSchema,
);
export const mealsStoredSchema = storedDataSchema(mealsDataSchema);
export const clientOnlyFoodsStoredSchema = storedDataSchema(
  clientOnlyFoodsDataSchema,
);
export const clientOnlyFavoriteFoodsStoredSchema = storedDataSchema(
  clientOnlyFavoriteFoodsDataSchema,
);
export const settingsStoredSchema = storedDataSchema(settingsDataSchema);
export const flexGoalsStoredSchema = storedDataSchema(flexGoalsDataSchema);
export const puzzlesStoredSchema = storedDataSchema(puzzlesDataSchema);

export type StoredDashboards = StoredData<DashboardsData>;
export type StoredClientOnlyGoals = StoredData<ClientOnlyGoalsData>;
export type StoredMeals = StoredData<MealsData>;
export type StoredClientOnlyFoods = StoredData<ClientOnlyFoodsData>;
export type StoredClientOnlyFavoriteFoods =
  StoredData<ClientOnlyFavoriteFoodsData>;
export type StoredSettings = StoredData<SettingsData>;
export type StoredFlexGoals = StoredData<FlexGoalsData>;
