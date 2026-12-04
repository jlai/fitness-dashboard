import { createStore } from "jotai";

import {
  calendarDayAtom,
  parseCalendarDay,
} from "@/app/history/calendar/day-navigation";

describe("calendar day navigation", () => {
  it.each(["2026-12-04", "2024-02-29"])("accepts %s", (date) => {
    expect(parseCalendarDay(date)).toBe(date);
  });

  it.each([
    "2026-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-00-01",
    "2026-1-1",
    "2026-12-04<script>",
    "",
  ])("rejects %s", (date) => {
    expect(parseCalendarDay(date)).toBeNull();
  });

  it("reads direct links, follows hash changes, and writes plain dates", () => {
    window.location.hash = "day=2026-12-04";
    const store = createStore();
    const unsubscribe = store.sub(calendarDayAtom, () => {});
    try {
      expect(store.get(calendarDayAtom)).toBe("2026-12-04");
      store.set(calendarDayAtom, "2026-12-05");
      expect(window.location.hash).toBe("#day=2026-12-05");
      window.location.hash = "day=2026-12-04";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      expect(store.get(calendarDayAtom)).toBe("2026-12-04");
      window.location.hash = "day=2026-02-30";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      expect(store.get(calendarDayAtom)).toBeNull();
      store.set(calendarDayAtom, null);
      expect(window.location.hash).not.toContain("2026-");
    } finally {
      unsubscribe();
      window.location.hash = "";
    }
  });
});
