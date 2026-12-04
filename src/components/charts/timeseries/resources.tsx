import { pick, uniq } from "es-toolkit";

import { TIME_SERIES_CONFIGS } from "@/api/times-series";
import type { GoogleHealthScope } from "@/config/google-health-scopes";

import {
  BmiChart,
  CaloriesConsumedChart,
  FatChart,
  SleepChart,
  WaterChart,
  WeightChart,
} from "./simple";
import { ActiveZoneMinutesChart } from "./stacked";
import {
  HeartRateVariabilityChart,
  HeartRateZonesChart,
  RestingHeartRateChart,
} from "./heart-rate";
import { CalorieBalanceChart } from "./calorie-balance";
import {
  ActiveCaloriesBurnedChart,
  CaloriesBurnedChart,
  DistanceChart,
  FloorsChart,
  StepsChart,
} from "./activity";
import { BreathingRateChart } from "./advanced/breathing-rate";
import { SkinTemperatureChart } from "./advanced/skin-temperature";
import { Spo2Chart } from "./advanced/spo2";
import { CardioFitnessChart } from "./advanced/cardio-fitness";

export interface ChartResourceConfig {
  label: string;
  component: React.ComponentType<object>;
  requiredScopes: Array<GoogleHealthScope>;
  maxDays: number;
  supportsIntraday?: boolean;
}

export const CHART_RESOURCE_CONFIGS: Record<string, ChartResourceConfig> = {
  steps: {
    label: "Steps",
    component: StepsChart,
    supportsIntraday: true,
    ...pick(TIME_SERIES_CONFIGS.steps, ["maxDays", "requiredScopes"]),
  },
  distance: {
    label: "Distance",
    component: DistanceChart,
    ...pick(TIME_SERIES_CONFIGS.distance, ["maxDays", "requiredScopes"]),
  },
  calories: {
    label: "Calories burned",
    component: CaloriesBurnedChart,
    ...pick(TIME_SERIES_CONFIGS.calories, ["maxDays", "requiredScopes"]),
  },
  "active-calories": {
    label: "Active calories burned",
    component: ActiveCaloriesBurnedChart,
    ...pick(TIME_SERIES_CONFIGS["active-calories"], [
      "maxDays",
      "requiredScopes",
    ]),
  },
  floors: {
    label: "Floors",
    component: FloorsChart,
    ...pick(TIME_SERIES_CONFIGS.floors, ["maxDays", "requiredScopes"]),
  },
  sleep: {
    label: "Sleep",
    component: SleepChart,
    ...pick(TIME_SERIES_CONFIGS.sleep, ["maxDays", "requiredScopes"]),
  },
  "resting-heart-rate": {
    label: "Resting heart rate",
    component: RestingHeartRateChart,
    ...pick(TIME_SERIES_CONFIGS.heart, ["maxDays", "requiredScopes"]),
  },
  hrv: {
    label: "Heart Rate Variability (HRV)",
    component: HeartRateVariabilityChart,
    ...pick(TIME_SERIES_CONFIGS.hrv, ["maxDays", "requiredScopes"]),
  },
  "heart-rate-zones": {
    label: "Heart rate zones",
    component: HeartRateZonesChart,
    ...pick(TIME_SERIES_CONFIGS.heart, ["maxDays", "requiredScopes"]),
  },
  weight: {
    label: "Weight (trend)",
    component: WeightChart,
    ...pick(TIME_SERIES_CONFIGS.weight, ["maxDays", "requiredScopes"]),
  },
  fat: {
    label: "Fat (trend)",
    component: FatChart,
    ...pick(TIME_SERIES_CONFIGS.fat, ["maxDays", "requiredScopes"]),
  },
  bmi: {
    label: "BMI (trend)",
    component: BmiChart,
    ...pick(TIME_SERIES_CONFIGS.bmi, ["maxDays", "requiredScopes"]),
  },
  water: {
    label: "Water logged",
    component: WaterChart,
    ...pick(TIME_SERIES_CONFIGS.water, ["maxDays", "requiredScopes"]),
  },
  "calories-in": {
    label: "Calories logged",
    component: CaloriesConsumedChart,
    ...pick(TIME_SERIES_CONFIGS["calories-in"], ["maxDays", "requiredScopes"]),
  },
  "active-zone-minutes": {
    label: "Active Zone Minutes",
    component: ActiveZoneMinutesChart,
    ...pick(TIME_SERIES_CONFIGS["active-zone-minutes"], [
      "maxDays",
      "requiredScopes",
    ]),
  },
  "calorie-balance": {
    label: "Calories in vs out",
    component: CalorieBalanceChart,
    requiredScopes: uniq([
      ...TIME_SERIES_CONFIGS.calories.requiredScopes,
      ...TIME_SERIES_CONFIGS["calories-in"].requiredScopes,
    ]),
    maxDays: 1095,
  },
  "breathing-rate": {
    label: "Breathing rate",
    component: BreathingRateChart,
    ...pick(TIME_SERIES_CONFIGS["breathing-rate"], [
      "maxDays",
      "requiredScopes",
    ]),
  },
  "skin-temperature": {
    label: "Skin temperature",
    component: SkinTemperatureChart,
    ...pick(TIME_SERIES_CONFIGS["skin-temperature"], [
      "maxDays",
      "requiredScopes",
    ]),
  },
  spo2: {
    label: "Oxygen saturation (SpO2)",
    component: Spo2Chart,
    ...pick(TIME_SERIES_CONFIGS["spo2"], ["maxDays", "requiredScopes"]),
  },
  "cardio-score": {
    label: "Cardio score (VO2 Max)",
    component: CardioFitnessChart,
    ...pick(TIME_SERIES_CONFIGS["cardio-score"], ["maxDays", "requiredScopes"]),
  },
};

export type ChartResource = keyof typeof CHART_RESOURCE_CONFIGS;

export const CHART_RESOURCE_MENU_ITEMS: Array<ChartResource | "-"> = [
  "steps",
  "distance",
  "calories",
  "active-calories",
  "floors",
  "-",
  "sleep",
  "resting-heart-rate",
  "hrv",
  "heart-rate-zones",
  "active-zone-minutes",
  "-",
  "weight",
  "fat",
  "bmi",
  "-",
  "calorie-balance",
  "calories-in",
  "water",
  "-",
  "breathing-rate",
  "spo2",
  "skin-temperature",
  "cardio-score",
];
