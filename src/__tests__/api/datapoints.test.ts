import dayjs from "dayjs";

import {
  isDataPointFromThisApp,
  isValidDataPointId,
  rollupPageSize,
} from "@/api/datapoints";
import { GOOGLE_OAUTH_CLIENT_ID } from "@/config";

const FIFTEEN_MINUTES = 900;
const FIVE_MINUTES = 300;
const ONE_MINUTE = 60;
const SECONDS_PER_DAY = 24 * 60 * 60;

describe("rollupPageSize", () => {
  const start = dayjs("2024-05-07T00:00:00Z");

  it("requests one day of 15-minute distance windows", () => {
    expect(rollupPageSize("distance", "900s", start, start.add(1, "day"))).toBe(
      96,
    );
  });

  it("keeps 15-minute distance windows within 90 days", () => {
    const pageSize = rollupPageSize(
      "distance",
      "900s",
      start,
      start.add(90, "day"),
    );

    expect(pageSize * FIFTEEN_MINUTES).toBeLessThanOrEqual(
      90 * SECONDS_PER_DAY,
    );
    expect(pageSize).toBe(8640);
  });

  it("keeps 5-minute total-calories windows within 14 days", () => {
    const pageSize = rollupPageSize(
      "total-calories",
      "300s",
      start,
      start.add(1, "day"),
    );

    expect(pageSize).toBe(288);
    expect(pageSize * FIVE_MINUTES).toBeLessThanOrEqual(14 * SECONDS_PER_DAY);
  });

  it("caps 1-minute windows at the API page size", () => {
    const pageSize = rollupPageSize(
      "total-calories",
      "60s",
      start,
      start.add(14, "day"),
    );

    expect(pageSize).toBe(10000);
    expect(pageSize * ONE_MINUTE).toBeLessThanOrEqual(14 * SECONDS_PER_DAY);
  });
});

describe("isValidDataPointId", () => {
  it("accepts 1-63 character ids of lowercase letters, numbers, and hyphens", () => {
    expect(isValidDataPointId("a")).toBe(true);
    expect(isValidDataPointId("abc")).toBe(true);
    expect(isValidDataPointId("abcd")).toBe(true);
    expect(isValidDataPointId("a1b2")).toBe(true);
    expect(isValidDataPointId("banana-split")).toBe(true);
    expect(isValidDataPointId("a1b2c3d4-e5f6-7890-1234-567890abcdef")).toBe(
      true,
    );
    expect(isValidDataPointId("a".repeat(63))).toBe(true);
  });

  it("rejects empty ids, too-long ids, or use other characters", () => {
    expect(isValidDataPointId("")).toBe(false);
    expect(isValidDataPointId("a".repeat(64))).toBe(false);
    expect(isValidDataPointId("ABCD")).toBe(false);
    expect(isValidDataPointId("ab_cd")).toBe(false);
    expect(isValidDataPointId("ab/cd")).toBe(false);
    expect(isValidDataPointId("ab cd")).toBe(false);
  });
});

describe("isDataPointFromThisApp", () => {
  it("is true when googleWebClientId matches this app's OAuth client id", () => {
    expect(
      isDataPointFromThisApp({
        dataSource: {
          application: { googleWebClientId: GOOGLE_OAUTH_CLIENT_ID },
        },
      }),
    ).toBe(true);
  });

  it("is false when googleWebClientId is missing or from another app", () => {
    expect(isDataPointFromThisApp({})).toBe(false);
    expect(
      isDataPointFromThisApp({
        dataSource: { application: { googleWebClientId: "other-client" } },
      }),
    ).toBe(false);
  });
});
