import {
  postSettingsSyncMessage,
  type SyncableSettingsStorage,
} from "./settings-sync";
import {
  assertValidSettingsKey,
  type StoredData,
  wrapStoredData,
} from "./types";

/**
 * In-memory SettingsStorage for tests and ephemeral backends.
 * Writes are broadcast so other tabs share the same session settings.
 */
export class MemorySettingsStorage implements SyncableSettingsStorage {
  private readonly store = new Map<string, StoredData<unknown>>();
  private readonly listeners = new Set<() => void>();

  /** True when at least one settings key has been written this session. */
  hasStoredData(): boolean {
    return this.store.size > 0;
  }

  /** Subscribe to store mutations (set / delete / seed). Returns unsubscribe. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Synchronously seed a key (tests / e2e init). */
  seedSync<T>(key: string, data: T, version = 1): StoredData<T> {
    assertValidSettingsKey(key);
    const stored = wrapStoredData(data, version);
    this.store.set(key, stored);
    this.notify();
    return stored;
  }

  async get<T>(key: string): Promise<StoredData<T> | null> {
    assertValidSettingsKey(key);
    const value = this.store.get(key);
    return value ? (value as StoredData<T>) : null;
  }

  async set<T>(key: string, data: T, version?: number): Promise<StoredData<T>> {
    assertValidSettingsKey(key);
    const existing = this.store.get(key);
    const resolvedVersion = version ?? existing?.version ?? 1;
    const stored = wrapStoredData(data, resolvedVersion);
    this.store.set(key, stored);
    this.notify();
    postSettingsSyncMessage({ type: "set", backend: "memory", key, stored });
    return stored;
  }

  async delete(key: string): Promise<void> {
    assertValidSettingsKey(key);
    const existed = this.store.delete(key);
    if (existed) {
      this.notify();
      postSettingsSyncMessage({ type: "delete", backend: "memory", key });
    }
  }

  applyRemoteSet(key: string, stored: StoredData<unknown>): boolean {
    assertValidSettingsKey(key);
    const existing = this.store.get(key);
    if (existing && existing.updateTime >= stored.updateTime) {
      return false;
    }
    this.store.set(key, stored);
    this.notify();
    return true;
  }

  applyRemoteDelete(key: string): void {
    assertValidSettingsKey(key);
    if (this.store.delete(key)) {
      this.notify();
    }
  }

  getSnapshotEntries() {
    return [...this.store].map(([key, stored]) => ({ key, stored }));
  }
}
