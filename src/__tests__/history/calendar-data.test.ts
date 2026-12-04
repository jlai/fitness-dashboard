import dayjs from "dayjs";

import {
  calendarDays,
  calendarTime,
  groupCalendarEntries,
  groupCalendarEvents,
} from "@/app/history/calendar/calendar-data";

describe("history calendar dates", () => {
  it("includes complete weeks across year boundaries", () => {
    const days = calendarDays(dayjs("2026-12-01"));
    expect(days[0].format("YYYY-MM-DD")).toBe("2026-11-29");
    expect(days.at(-1)?.format("YYYY-MM-DD")).toBe("2027-01-02");
    expect(days.length % 7).toBe(0);
  });

  it("includes leap day and months spanning six weeks", () => {
    expect(
      calendarDays(dayjs("2024-02-01")).some(
        (day) => day.format("YYYY-MM-DD") === "2024-02-29",
      ),
    ).toBe(true);
    expect(calendarDays(dayjs("2026-08-01"))).toHaveLength(42);
  });

  it("uses the recorded civil day even when the UTC timestamp is on another day", () => {
    const time = calendarTime(
      {
        date: { year: 2026, month: 12, day: 1 },
        time: { hours: 23, minutes: 30 },
      },
      "2026-12-02T07:30:00Z",
    );
    expect(time.format("YYYY-MM-DD HH:mm")).toBe("2026-12-01 23:30");
  });

  it("groups multiple sessions in time order and excludes missing timestamps", () => {
    const entries = [
      "2026-12-01T15:00:00",
      "",
      "2026-12-02T07:00:00",
      "2026-12-01T07:00:00",
    ];
    const groups = groupCalendarEntries(entries, (time) =>
      calendarTime(undefined, time),
    );
    expect(groups.get("2026-12-01")).toEqual([entries[3], entries[0]]);
    expect(groups.get("2026-12-02")).toEqual([entries[2]]);
    expect(groups.size).toBe(2);
    expect(calendarTime().isValid()).toBe(false);
  });

  it("puts a nap after morning exercise and keeps overnight sleep on its wake-up day", () => {
    const overnight = {
      sleep: {
        interval: {
          startTime: "2026-12-01T23:00:00",
          endTime: "2026-12-02T07:00:00",
        },
      },
    };
    const nap = {
      sleep: {
        interval: {
          startTime: "2026-12-02T13:00:00",
          endTime: "2026-12-02T14:00:00",
        },
      },
    };
    const morning = {
      exercise: { interval: { startTime: "2026-12-02T09:00:00" } },
    };
    const afternoon = {
      exercise: { interval: { startTime: "2026-12-02T13:30:00" } },
    };

    const groups = groupCalendarEvents([nap, overnight], [afternoon, morning]);

    expect(groups.has("2026-12-01")).toBe(false);
    expect(groups.get("2026-12-02")?.map(({ entry }) => entry)).toEqual([
      overnight,
      morning,
      nap,
      afternoon,
    ]);
  });
});
