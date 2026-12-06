import type {
  DataPoint,
  DataSourcePlatform,
} from "@generated/orval/fetch/google-health-api/models";

import { WEBSITE_NAME } from "@/config";

import { isDataPointFromThisApp } from "./datapoints";

type DataPointWithSource = Pick<DataPoint, "dataSource">;

export type LogSource = "app" | "google-health" | "third-party";

/** Known third-party Google OAuth client IDs and their app names. */
export const THIRD_PARTY_CLIENT_NAMES = new Map([
  [
    "459251996933-kd0gke900dnof1tt22gkebch5u5q6i70.apps.googleusercontent.com",
    "MyFitnessPal",
  ],
  [
    "579537168227-746ej3q0phet774p28v11e2ats2vd7ls.apps.googleusercontent.com", // unverified
    "MyNetDiary",
  ],
]);

/** Known third-party Fitbit Web API client IDs and their app names. */
export const FITBIT_WEB_API_CLIENT_NAMES = new Map([
  ["229HT3", "Cronometer (Fitbit API)"],
  ["23PKGH", "Fitness Dashboard (Fitbit API)"],
  ["228VC7", "MyFitnessPal (Fitbit API)"],
]);

const PLATFORM_NAMES: Partial<Record<DataSourcePlatform, string>> = {
  HEALTH_CONNECT: "Health Connect",
  HEALTH_KIT: "HealthKit",
  FIT: "Google Fit",
  NEST: "Nest",
  GOOGLE_PARTNER_INTEGRATION: "Google Partner Integration",
};

export function getLogSource(dataPoint: DataPointWithSource): LogSource {
  if (isDataPointFromThisApp(dataPoint)) {
    return "app";
  }
  return dataPoint.dataSource?.platform === "FITBIT"
    ? "google-health"
    : "third-party";
}

export function getAppName(dataPoint: DataPointWithSource): string {
  const source = getLogSource(dataPoint);
  if (source === "app") return WEBSITE_NAME;
  if (source === "google-health") return "Google Health";

  const { platform, application } = dataPoint.dataSource ?? {};
  const { packageName, googleWebClientId, webClientId } = application ?? {};
  const platformName =
    platform &&
    platform !== "PLATFORM_UNSPECIFIED" &&
    platform !== "FITBIT_WEB_API" &&
    platform !== "GOOGLE_WEB_API"
      ? (PLATFORM_NAMES[platform] ?? platform.replaceAll("_", " "))
      : undefined;

  if (!platformName) {
    const knownAppName =
      THIRD_PARTY_CLIENT_NAMES.get(googleWebClientId ?? "") ??
      FITBIT_WEB_API_CLIENT_NAMES.get(webClientId ?? "");
    if (knownAppName) return knownAppName;
  }

  const details = [
    packageName,
    googleWebClientId && `internal id: ${googleWebClientId}`,
    webClientId && `internal id: ${webClientId}`,
  ].filter(Boolean);
  if (details.length === 0) return platformName ?? "a 3rd party app";

  return `${platformName ?? "3rd party app"} (${details.join(", ")})`;
}
