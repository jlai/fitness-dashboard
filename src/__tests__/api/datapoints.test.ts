import dayjs from "dayjs";

import { healthUsersDataTypesDataPointsList } from "../../../generated/orval/fetch/google-health-api/users/users";

import {
  buildDatapointsQuery,
  isDataPointFromThisApp,
  listDataPoints,
  isValidDataPointId,
  rollupPageSize,
} from "@/api/datapoints";
import { GOOGLE_OAUTH_CLIENT_ID } from "@/config";

jest.mock(
  "../../../generated/orval/fetch/google-health-api/users/users",
  () => ({
    healthUsersDataTypesDataPointsList: jest.fn(),
  }),
);

const mockedList = jest.mocked(healthUsersDataTypesDataPointsList);

function listResponse(dataPoints: unknown[], nextPageToken?: string) {
  return { data: { dataPoints, nextPageToken } } as never;
}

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

describe("listing exercises", () => {
  const exercisePage = (count: number, offset: number) =>
    Array.from({ length: count }, (_, i) => ({
      name: `users/me/dataTypes/exercise/dataPoints/ex-${offset + i}`,
      exercise: {},
    }));

  beforeEach(() => {
    mockedList.mockReset();
  });

  it("follows page tokens when there are more than 25 exercises", async () => {
    mockedList
      .mockResolvedValueOnce(listResponse(exercisePage(25, 0), "page-2"))
      .mockResolvedValueOnce(listResponse(exercisePage(25, 25), "page-3"))
      .mockResolvedValueOnce(listResponse(exercisePage(7, 50)));

    const { dataPoints } = await listDataPoints("exercise", "some filter");

    expect(dataPoints).toHaveLength(57);
    expect(dataPoints[0].name).toMatch(/ex-0$/);
    expect(dataPoints[56].name).toMatch(/ex-56$/);

    expect(mockedList).toHaveBeenCalledTimes(3);
    expect(mockedList.mock.calls.map(([, , params]) => params)).toEqual([
      { filter: "some filter", pageSize: 25, pageToken: undefined },
      { filter: "some filter", pageSize: 25, pageToken: "page-2" },
      { filter: "some filter", pageSize: 25, pageToken: "page-3" },
    ]);
  });

  it("loads every page through the datapoints query for a date range", async () => {
    mockedList
      .mockResolvedValueOnce(listResponse(exercisePage(25, 0), "page-2"))
      .mockResolvedValueOnce(listResponse(exercisePage(1, 25)));

    const query = buildDatapointsQuery(
      "exercise",
      dayjs("2026-11-01"),
      dayjs("2026-12-01"),
    );
    const { dataPoints } = await (
      query.queryFn as () => Promise<{ dataPoints: unknown[] }>
    )();

    expect(dataPoints).toHaveLength(26);
    expect(mockedList).toHaveBeenCalledTimes(2);
    expect(mockedList.mock.calls[0][2]?.filter).toBe(
      'exercise.interval.civil_start_time >= "2026-11-01" AND exercise.interval.civil_start_time < "2026-12-01"',
    );
  });
});
