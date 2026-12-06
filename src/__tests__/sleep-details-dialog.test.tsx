import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dayjs from "dayjs";
import { ConfirmProvider } from "material-ui-confirm";

import { healthUsersDataTypesDataPointsBatchDelete } from "../../generated/orval/fetch/google-health-api/users/users";
import type { SleepDataPoint } from "@/api/sleep/helpers";
import SleepDetailsDialogContent from "@/components/sleep/sleep-details-dialog";
import { SleepLogDialog } from "@/components/sleep/sleep-log-dialog";
import { GOOGLE_OAUTH_CLIENT_ID } from "@/config";

jest.mock("../../generated/orval/fetch/google-health-api/users/users", () => ({
  healthUsersDataTypesDataPointsBatchDelete: jest.fn(),
}));

jest.mock("@/components/sleep/sleep-metrics", () => ({
  useSleepMetrics: () => ({ loading: false, failed: false, series: [] }),
}));

jest.mock("@/storage/settings", () => ({
  sleepDetailsAtom: jest
    .requireActual("jotai")
    .atom({ hideDetailedGraphs: false }),
}));

test("shows efficiency even when a sleep log has no stages", async () => {
  render(
    <SleepDetailsDialogContent
      sleep={{
        interval: {
          startTime: "2026-12-02T00:00:00Z",
          endTime: "2026-12-02T08:00:00Z",
        },
        summary: { minutesAsleep: "432", minutesInSleepPeriod: "480" },
      }}
    />,
  );

  const table = within(screen.getByRole("table", { name: "Sleep details" }));
  expect(table.getByRole("cell", { name: "90%" })).toBeTruthy();
  expect(table.queryByRole("rowheader", { name: "Source" })).toBeNull();

  fireEvent.mouseOver(table.getByText("Sleep efficiency"));
  expect((await screen.findByRole("tooltip")).textContent).toBe(
    "Time asleep / time in bed",
  );
});

function renderSleepLogDialog(
  log: Pick<SleepDataPoint, "name" | "dataSource">,
) {
  const onClose = jest.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfirmProvider>
        <SleepLogDialog
          open
          onClose={onClose}
          endTime={dayjs("2026-12-02T08:00:00Z")}
          dataPoint={{
            ...log,
            sleep: {
              interval: {
                startTime: "2026-12-02T00:00:00Z",
                endTime: "2026-12-02T08:00:00Z",
              },
            },
          }}
        />
      </ConfirmProvider>
    </QueryClientProvider>,
  );
  return onClose;
}

test("opens the source popup from the shared sleep log dialog", async () => {
  const onClose = renderSleepLogDialog({
    dataSource: {
      platform: "FITBIT_WEB_API",
      application: { webClientId: "229HT3" },
      device: { displayName: "Fitbit Charge 6" },
    },
  });

  const sourceButton = await screen.findByRole("button", {
    name: "Log source",
  });
  fireEvent.click(screen.getByRole("button", { name: "close" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog", { name: "Log source" })).toBeNull();
  fireEvent.click(sourceButton);

  const popup = within(screen.getByRole("dialog", { name: "Log source" }));
  expect(popup.getByText("Cronometer (Fitbit API)")).toBeTruthy();
  expect(popup.getByText("Fitbit Charge 6")).toBeTruthy();
});

test.each([
  ["googleWebClientId", "unknown.apps.googleusercontent.com"],
  ["webClientId", "ABC123"],
])("shows an unknown app's %s in the source popup", async (field, clientId) => {
  renderSleepLogDialog({
    dataSource: { application: { [field]: clientId } },
  });

  fireEvent.click(await screen.findByRole("button", { name: "Log source" }));

  const popup = within(screen.getByRole("dialog", { name: "Log source" }));
  expect(
    popup.getByText(`3rd party app (internal id: ${clientId})`),
  ).toBeTruthy();
});

test.each([
  {
    platform: "FITBIT",
    application: { packageName: "com.google.fitbit" },
    expected: "Google Health",
  },
  {
    platform: "HEALTH_KIT",
    application: { packageName: "com.whatever" },
    expected: "HealthKit (com.whatever)",
  },
  {
    platform: "HEALTH_CONNECT",
    application: { packageName: "com.whatever" },
    expected: "Health Connect (com.whatever)",
  },
  {
    platform: "NEST",
    expected: "Nest",
  },
  {
    platform: "GOOGLE_WEB_API",
    application: {
      googleWebClientId:
        "459251996933-kd0gke900dnof1tt22gkebch5u5q6i70.apps.googleusercontent.com",
    },
    expected: "MyFitnessPal",
  },
] as const)(
  "shows $expected for $platform in the source popup",
  async ({ platform, expected, ...metadata }) => {
    renderSleepLogDialog({ dataSource: { platform, ...metadata } });

    fireEvent.click(await screen.findByRole("button", { name: "Log source" }));

    const popup = within(screen.getByRole("dialog", { name: "Log source" }));
    expect(popup.getByText(expected)).toBeTruthy();
  },
);

test("deletes an owned sleep log after confirmation and closes on success", async () => {
  const name = "users/me/dataTypes/sleep/dataPoints/sleep-log-1";
  const deleteSleepLog = jest.mocked(healthUsersDataTypesDataPointsBatchDelete);
  const response =
    Promise.withResolvers<Awaited<ReturnType<typeof deleteSleepLog>>>();
  deleteSleepLog.mockReturnValueOnce(response.promise);
  const onClose = renderSleepLogDialog({
    name,
    dataSource: { application: { googleWebClientId: GOOGLE_OAUTH_CLIENT_ID } },
  });

  fireEvent.click(await screen.findByRole("button", { name: "delete" }));
  const confirmation = within(
    await screen.findByRole("dialog", { name: "Delete sleep log?" }),
  );
  expect(deleteSleepLog).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.click(confirmation.getByRole("button", { name: "Delete" }));
  await waitFor(() =>
    expect(deleteSleepLog).toHaveBeenCalledWith("me", "sleep", {
      names: [name],
    }),
  );
  expect(onClose).not.toHaveBeenCalled();

  response.resolve({
    data: { done: true },
    status: 200,
    headers: new Headers(),
  });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});
