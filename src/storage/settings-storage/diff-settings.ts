export type SettingsDiffRow = {
  /** Dotted path of the changed value, e.g. `clientOnlyGoals[0].value`. */
  path: string;
  /** Formatted value in this browser, or null when absent. */
  memory: string | null;
  /** Formatted value in Google Drive, or null when absent. */
  drive: string | null;
};

export type SettingsKeyDiff<K extends string = string> = {
  key: K;
  rows: SettingsDiffRow[];
};

function isContainer(value: unknown): value is object {
  return value !== null && typeof value === "object";
}

/** Flatten nested objects/arrays into path → leaf value (empty containers are leaves). */
export function flattenSettings(
  value: unknown,
  path = "",
  out: Map<string, string> = new Map(),
): Map<string, string> {
  if (isContainer(value)) {
    const entries: [string, unknown][] = Array.isArray(value)
      ? value.map((item, i) => [`[${i}]`, item])
      : Object.entries(value).map(([k, v]) => [path ? `.${k}` : k, v]);
    if (entries.length > 0) {
      for (const [suffix, child] of entries) {
        flattenSettings(child, path + suffix, out);
      }
      return out;
    }
  }
  out.set(path || "(value)", JSON.stringify(value) ?? "undefined");
  return out;
}

/** Rows for every path whose value differs between memory and Drive. */
export function diffSettingsData(
  memoryData: unknown,
  driveData: unknown,
): SettingsDiffRow[] {
  const memory = flattenSettings(memoryData);
  const drive = flattenSettings(driveData);
  const paths = new Set([...memory.keys(), ...drive.keys()]);
  const rows: SettingsDiffRow[] = [];
  for (const path of [...paths].sort()) {
    const m = memory.get(path) ?? null;
    const d = drive.get(path) ?? null;
    if (m !== d) {
      rows.push({ path, memory: m, drive: d });
    }
  }
  return rows;
}
