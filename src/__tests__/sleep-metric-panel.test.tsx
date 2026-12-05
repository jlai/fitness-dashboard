import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { scaleTime } from "@visx/scale";

import { SleepStageType } from "@generated/orval/fetch/google-health-api/models";

import { SleepMetricPanel } from "@/components/sleep/sleep-metric-panel";
import { DateFormats } from "@/utils/date-formats";

test("breaks the line only at gaps longer than 15 minutes", () => {
  const start = Date.parse("2026-12-02T00:00:00Z");
  const points = [0, 15, 35, 40].map((minutes) => ({
    time: start + minutes * 60_000,
    value: 65,
  }));
  render(
    <SleepMetricPanel
      series={{
        key: "heartRate",
        label: "Heart rate",
        unit: "bpm",
        points,
      }}
      sleep={{}}
      xScale={scaleTime({
        domain: [points[0].time, points[3].time],
        range: [40, 160],
      })}
      width={200}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Heart rate (bpm)" }));
  const plot = screen.getByRole("img", { name: "Heart rate during sleep" });
  const path = plot.querySelector(".visx-linepath")?.getAttribute("d");
  expect(path?.match(/[ML]/g)).toEqual(["M", "L", "M", "L"]);
  expect(plot.querySelectorAll("circle")).toHaveLength(0);
});

test("shows the nearest point and its sleep stage without measuring a detached tooltip anchor", async () => {
  const start = Date.parse("2026-12-02T00:00:00Z");
  const second = start + 5 * 60 * 1000;
  render(
    <SleepMetricPanel
      series={{
        key: "heartRate",
        label: "Heart rate",
        unit: "bpm",
        points: [
          { time: start, value: 65 },
          { time: second, value: 65 },
        ],
      }}
      sleep={{
        stages: [
          {
            startTime: new Date(start).toISOString(),
            endTime: new Date(second + 60_000).toISOString(),
            type: SleepStageType.LIGHT,
          },
        ],
        shortAwakenings: [
          {
            startTime: new Date(second).toISOString(),
            endTime: new Date(second + 30_000).toISOString(),
            type: SleepStageType.AWAKE,
          },
        ],
      }}
      xScale={scaleTime({ domain: [start, second], range: [90, 110] })}
      width={200}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Heart rate (bpm)" }));
  const plot = screen.getByRole("img", { name: "Heart rate during sleep" });
  jest.spyOn(plot, "getBoundingClientRect").mockReturnValue({
    left: 250,
    top: 300,
    width: 200,
    height: 125,
  } as DOMRect);

  fireEvent.mouseMove(plot, { clientX: 357, clientY: 365 });
  expect(screen.getByRole("tooltip").textContent).toContain(
    `${DateFormats.TIME.format(new Date(second))}: 65 bpm`,
  );
  expect(screen.getByText("Sleep stage: Awake")).toBeTruthy();
  expect(plot.querySelector('circle[stroke="white"]')?.getAttribute("cx")).toBe(
    "110",
  );

  const highlight = plot.querySelector('circle[stroke="white"]')!;
  const anchorConnected: boolean[] = [];
  jest.spyOn(highlight, "getBoundingClientRect").mockImplementation(() => {
    anchorConnected.push(highlight.isConnected);
    return new DOMRect(
      250 + Number(highlight.getAttribute("cx")) - 5,
      300 + Number(highlight.getAttribute("cy")) - 5,
      10,
      10,
    );
  });

  fireEvent.mouseMove(plot, { clientX: 343, clientY: 365 });
  expect(screen.getByRole("tooltip").textContent).toContain(
    `${DateFormats.TIME.format(new Date(start))}: 65 bpm`,
  );
  expect(screen.getByText("Sleep stage: Light")).toBeTruthy();
  expect(plot.querySelector('circle[stroke="white"]')?.getAttribute("cx")).toBe(
    "90",
  );
  await waitFor(() => expect(anchorConnected.length).toBeGreaterThan(0));
  expect(anchorConnected.every(Boolean)).toBe(true);

  fireEvent.mouseMove(plot, { clientX: 385, clientY: 365 });
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(plot.querySelector('circle[stroke="white"]')).toBeNull();
});
