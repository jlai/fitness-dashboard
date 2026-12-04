import dayjs from "dayjs";
import { atom } from "jotai";
import { atomWithLocation } from "jotai-location";

export function parseCalendarDay(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = dayjs(value);
  return day.isValid() && day.format("YYYY-MM-DD") === value ? value : null;
}

export type CalendarNavigation = {
  view: "day" | "week" | "month";
  date: string;
};

const calendarLocationAtom = atomWithLocation({
  subscribe: (callback) => {
    window.addEventListener("hashchange", callback);
    window.addEventListener("popstate", callback);
    return () => {
      window.removeEventListener("hashchange", callback);
      window.removeEventListener("popstate", callback);
    };
  },
});

export const calendarNavigationAtom = atom(
  (get): CalendarNavigation | null => {
    const params = new URLSearchParams(
      get(calendarLocationAtom).hash?.replace(/^#/, ""),
    );
    for (const view of ["day", "week", "month"] as const) {
      const value = params.get(view);
      if (!value) continue;
      const date =
        view === "month"
          ? /^\d{4}-\d{2}$/.test(value)
            ? parseCalendarDay(`${value}-01`)
            : null
          : parseCalendarDay(value);
      if (date) return { view, date };
    }
    return null;
  },
  (get, set, next: CalendarNavigation | null) => {
    if (next && !parseCalendarDay(next.date)) return;
    const location = get(calendarLocationAtom);
    const params = new URLSearchParams(location.hash?.replace(/^#/, ""));
    for (const view of ["day", "week", "month"]) params.delete(view);
    if (next) {
      params.set(
        next.view,
        next.view === "month" ? next.date.slice(0, 7) : next.date,
      );
    }
    set(calendarLocationAtom, { ...location, hash: params.toString() });
  },
);

export const calendarDayAtom = atom(
  (get) => {
    const navigation = get(calendarNavigationAtom);
    return navigation?.view === "day" ? navigation.date : null;
  },
  (_get, set, date: string | null) => {
    set(calendarNavigationAtom, date ? { view: "day", date } : null);
  },
);
