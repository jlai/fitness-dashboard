import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { SleepTimeControls } from "@/app/settings/goals/sleep-time-controls";
import { setDateFormatLocale } from "@/utils/date-formats";

beforeEach(() => setDateFormatLocale("en-US", "h12"));
afterEach(() => setDateFormatLocale(undefined, undefined));

function Editor({ initial }: { initial: [number, number] | null }) {
  const [value, setValue] = useState(initial);
  return <SleepTimeControls value={value} onChange={setValue} />;
}

it("shows one evening-to-evening slider with overnight defaults", () => {
  render(<Editor initial={[300, 720]} />);
  expect(screen.getAllByText("8:00 PM")).toHaveLength(2);
  expect(screen.getByText("Midnight")).toBeTruthy();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  const bed = screen.getByRole("slider", {
    name: "Bed time before 11:00 PM",
  }) as HTMLInputElement;
  expect([bed.min, bed.max, bed.step]).toEqual(["120", "1560", "30"]);
  fireEvent.change(bed, { target: { value: "120" } });
  fireEvent.change(
    screen.getByRole("slider", { name: "Wake time before 6:00 AM" }),
    { target: { value: "1560" } },
  );
  expect(screen.getByRole("heading").textContent).toContain("Any time");
});

it("uses the 24-hour preference for marks, handles, and the summary", () => {
  setDateFormatLocale("en-US", "h23");
  render(<Editor initial={[300, 720]} />);
  expect(screen.getAllByText("20:00")).toHaveLength(2);
  expect(screen.getByText("Midnight")).toBeTruthy();
  expect(
    screen.getByRole("slider", { name: "Bed time before 23:00" }),
  ).toBeTruthy();
  expect(screen.getByRole("heading").textContent).toContain(
    "Wake time before 06:00",
  );
});

it("retains a saved afternoon bedtime when the wake time changes", () => {
  render(<Editor initial={[-163, 720]} />);
  const wake = screen.getByRole("slider", { name: "Wake time before 6:00 AM" });
  fireEvent.change(wake, { target: { value: "750" } });
  expect(
    screen.getByRole("slider", { name: "Bed time before 3:17 PM" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("slider", { name: "Wake time before 6:30 AM" }),
  ).toBeTruthy();
});

it.each([
  ["Bed time", "Wake time", 720, 750, "6:30 AM", 300, "11:00 PM"],
  ["Wake time", "Bed time", 300, 270, "10:30 PM", 720, "6:00 AM"],
] as const)(
  "lets the %s handle cross the other cutoff and return",
  (moving, fixed, tie, crossed, invertedLabel, original, originalLabel) => {
    render(<Editor initial={[300, 720]} />);
    const slider = () =>
      screen.getByRole("slider", { name: new RegExp(moving) });
    const stationary = screen
      .getByRole("slider", { name: new RegExp(fixed) })
      .getAttribute("aria-label");
    fireEvent.change(slider(), { target: { value: String(tie) } });
    fireEvent.keyDown(slider(), {
      key: crossed > tie ? "ArrowRight" : "ArrowLeft",
    });
    expect(slider().getAttribute("aria-label")).toContain(invertedLabel);
    expect(screen.getByRole("slider", { name: stationary! })).toBeTruthy();
    fireEvent.change(slider(), { target: { value: String(original) } });
    expect(slider().getAttribute("aria-label")).toContain(originalLabel);
  },
);

it("reopens a crossed range with the wake cutoff on the following day", () => {
  const onChange = jest.fn();
  const { rerender } = render(
    <SleepTimeControls value={[300, 720]} onChange={onChange} />,
  );
  fireEvent.change(screen.getByRole("slider", { name: /Wake time/ }), {
    target: { value: "270" },
  });
  expect(onChange).toHaveBeenCalledWith([300, 1710]);
  rerender(
    <SleepTimeControls value={onChange.mock.calls[0][0]} onChange={onChange} />,
  );
  expect(
    screen
      .getAllByRole("slider")
      .map((slider) => slider.getAttribute("aria-label")),
  ).toEqual(["Wake time before 10:30 PM", "Bed time before 11:00 PM"]);
});
