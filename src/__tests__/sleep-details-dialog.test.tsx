import { fireEvent, render, screen, within } from "@testing-library/react";
import { Dialog, DialogTitle } from "@mui/material";

import { LogSourceInfoButton } from "@/components/log-source-info-button";
import SleepDetailsDialogContent from "@/components/sleep/sleep-details-dialog";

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

test("opens the source popup from a dialog header", () => {
  render(
    <Dialog open aria-label="Sleep">
      <DialogTitle>
        Sleep
        <LogSourceInfoButton
          dataPoint={{
            dataSource: {
              platform: "FITBIT_WEB_API",
              application: { webClientId: "229HT3" },
              device: { displayName: "Fitbit Charge 6" },
            },
          }}
        />
      </DialogTitle>
    </Dialog>,
  );

  expect(screen.queryByRole("dialog", { name: "Log source" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Log source" }));

  const popup = within(screen.getByRole("dialog", { name: "Log source" }));
  expect(popup.getByText("Cronometer (Fitbit API)")).toBeTruthy();
  expect(popup.getByText("Fitbit Charge 6")).toBeTruthy();
});
