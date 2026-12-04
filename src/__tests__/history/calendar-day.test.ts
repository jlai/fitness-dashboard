import { createStore } from "jotai";

import {
  calendarDayAtom,
  calendarNavigationAtom,
  parseCalendarDay,
} from "@/app/history/calendar/day-navigation";

describe("calendar day navigation", () => {
  it.each([
    ["week=2026-12-04", { view: "week", date: "2026-12-04" }],
    ["month=2026-12", { view: "month", date: "2026-12-01" }],
    ["week=2026-02-30", null],
    ["month=2026-13", null],
    ["month=2026-1", null],
    ["month=2026-12<script>", null],
  ])("reads and validates %s", (hash, expected) => {
    window.location.hash = hash;
    const store = createStore();
    const unsubscribe = store.sub(calendarNavigationAtom, () => {});
    try {
      expect(store.get(calendarNavigationAtom)).toEqual(expected);
    } finally {
      unsubscribe();
      window.location.hash = "";
    }
  });

  it("replaces other view params in one history entry and follows history changes", () => {
    window.location.hash =
      "day=2026-12-04&week=2026-12-01&month=2026-11&other=keep";
    const store = createStore();
    const unsubscribe = store.sub(calendarNavigationAtom, () => {});
    const pushState = jest.spyOn(window.history, "pushState");
    try {
      store.set(calendarNavigationAtom, { view: "week", date: "2026-12-04" });
      expect(window.location.hash).toBe("#other=keep&week=2026-12-04");
      expect(pushState).toHaveBeenCalledTimes(1);
      expect(store.get(calendarNavigationAtom)).toEqual({
        view: "week",
        date: "2026-12-04",
      });
      store.set(calendarNavigationAtom, { view: "month", date: "2026-12-04" });
      expect(window.location.hash).toBe("#other=keep&month=2026-12");
      store.set(calendarDayAtom, "2026-12-05");
      expect(window.location.hash).toBe("#other=keep&day=2026-12-05");
      window.history.replaceState(null, "", "#week=2026-11-29");
      window.dispatchEvent(new PopStateEvent("popstate"));
      expect(store.get(calendarNavigationAtom)).toEqual({
        view: "week",
        date: "2026-11-29",
      });
    } finally {
      pushState.mockRestore();
      unsubscribe();
      window.location.hash = "";
    }
  });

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
