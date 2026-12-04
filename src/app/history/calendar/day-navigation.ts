import dayjs from "dayjs";
import { atomWithHash } from "jotai-location";

export function parseCalendarDay(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = dayjs(value);
  return day.isValid() && day.format("YYYY-MM-DD") === value ? value : null;
}

export const calendarDayAtom = atomWithHash<string | null>("day", null, {
  serialize: (value) => (value ? (parseCalendarDay(value) ?? "") : ""),
  deserialize: parseCalendarDay,
});
