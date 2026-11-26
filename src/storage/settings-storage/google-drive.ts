"use client";

import { debounce, type DebouncedFunction } from "es-toolkit";

import {
  createAppDataFile,
  deleteAppDataFile,
  downloadAppDataFile,
  listAppDataFiles,
  updateAppDataFile,
} from "@/api/google-drive";
import { logError } from "@/utils/log-error";

import {
  postSettingsSyncMessage,
  type SyncableSettingsStorage,
} from "./settings-sync";
import {
  assertValidSettingsKey,
  parseStoredData,
  settingsKeyToFileName,
  type StoredData,
  wrapStoredData,
} from "./types";

/** Delay before persisting a settings key to Drive after the last write. */
export const DRIVE_SETTINGS_WRITE_DEBOUNCE_MS = 500;

type CacheEntry =
  | { kind: "present"; value: StoredData<unknown>; fileId?: string }
  | { kind: "missing" };

/**
 * SettingsStorage backed by the Google Drive application data folder.
 * Each key maps to `{key}.json`; invalid keys throw.
 * Builds a name→fileId index from a single folder list, then caches content
 * per key on first read. Drive API writes are debounced per key.
 * Writes are broadcast to other tabs, which adopt newer values instead of
 * persisting their stale copies over them.
 */
export class GoogleDriveSettingsStorage implements SyncableSettingsStorage {
  private readonly cache = new Map<string, CacheEntry>();
  /** Filename → Drive file id; built once via listAppDataFiles. */
  private fileIndex: Map<string, string> | null = null;
  private fileIndexPromise: Promise<Map<string, string>> | null = null;
  private readonly dirtyKeys = new Set<string>();
  private readonly debouncers = new Map<
    string,
    DebouncedFunction<() => void>
  >();
  private readonly inflightPersists = new Map<string, Promise<void>>();
  /** Bumped to abandon in-flight / scheduled persists (e.g. on disable). */
  private writeGeneration = 0;

  async get<T>(key: string): Promise<StoredData<T> | null> {
    assertValidSettingsKey(key);

    const cached = this.cache.get(key);
    if (cached) {
      return cached.kind === "present" ? (cached.value as StoredData<T>) : null;
    }

    const fileId = await this.lookupFileId(settingsKeyToFileName(key));
    if (!fileId) {
      this.cache.set(key, { kind: "missing" });
      return null;
    }

    const raw = await downloadAppDataFile(fileId);
    const parsed = parseStoredData<T>(JSON.parse(raw));

    // A local or remote-tab write may have landed while downloading.
    const current = this.cache.get(key);
    if (
      current?.kind === "present" &&
      current.value.updateTime >= parsed.updateTime
    ) {
      return current.value as StoredData<T>;
    }

    this.cache.set(key, {
      kind: "present",
      value: parsed,
      fileId,
    });
    return parsed;
  }

  async set<T>(key: string, data: T, version?: number): Promise<StoredData<T>> {
    assertValidSettingsKey(key);

    const existing = await this.getExistingForVersion(key);
    const resolvedVersion = version ?? existing?.version ?? 1;
    const stored = wrapStoredData(data, resolvedVersion);
    const fileName = settingsKeyToFileName(key);

    let fileId = existing?.fileId;
    if (!fileId && this.cache.get(key)?.kind !== "missing") {
      fileId = await this.lookupFileId(fileName);
    }

    this.cache.set(key, {
      kind: "present",
      value: stored,
      fileId,
    });
    this.dirtyKeys.add(key);
    this.schedulePersist(key);
    postSettingsSyncMessage({
      type: "set",
      backend: "drive",
      key,
      stored,
      fileId,
    });
    return stored;
  }

  async delete(key: string): Promise<void> {
    assertValidSettingsKey(key);

    this.cancelPersist(key);

    const inflight = this.inflightPersists.get(key);
    if (inflight) {
      await inflight.catch(() => undefined);
    }

    const cached = this.cache.get(key);
    let fileId = cached?.kind === "present" ? cached.fileId : undefined;

    const fileName = settingsKeyToFileName(key);
    if (!fileId && cached?.kind !== "missing") {
      fileId = await this.lookupFileId(fileName);
    }

    if (fileId) {
      await deleteAppDataFile(fileId);
    }

    this.removeFromIndex(fileName);
    this.cache.set(key, { kind: "missing" });
    postSettingsSyncMessage({ type: "delete", backend: "drive", key });
  }

  /**
   * Adopt a newer value written by another tab. That tab persists it, so any
   * pending local persist (of an older value) is dropped. If a local persist
   * is already in flight, re-persist afterwards so Drive ends on the newest.
   */
  applyRemoteSet(
    key: string,
    stored: StoredData<unknown>,
    fileId?: string,
  ): boolean {
    assertValidSettingsKey(key);

    const existing = this.cache.get(key);
    const knownFileId =
      (existing?.kind === "present" ? existing.fileId : undefined) ?? fileId;
    if (fileId) {
      this.setIndexEntry(settingsKeyToFileName(key), fileId);
    }

    if (
      existing?.kind === "present" &&
      existing.value.updateTime >= stored.updateTime
    ) {
      if (!existing.fileId && knownFileId) {
        this.cache.set(key, { ...existing, fileId: knownFileId });
      }
      return false;
    }

    this.cache.set(key, {
      kind: "present",
      value: stored,
      fileId: knownFileId,
    });
    this.cancelPersist(key);
    if (this.inflightPersists.has(key)) {
      this.dirtyKeys.add(key);
    }
    return true;
  }

  applyRemoteDelete(key: string): void {
    assertValidSettingsKey(key);
    this.cancelPersist(key);
    this.removeFromIndex(settingsKeyToFileName(key));
    this.cache.set(key, { kind: "missing" });
  }

  applyRemoteFileId(key: string, fileId: string): void {
    assertValidSettingsKey(key);
    this.setIndexEntry(settingsKeyToFileName(key), fileId);
    const cached = this.cache.get(key);
    if (cached?.kind === "present" && !cached.fileId) {
      this.cache.set(key, { ...cached, fileId });
    }
  }

  /** Values not yet confirmed on Drive, which a new tab couldn't download. */
  getSnapshotEntries() {
    const entries: Array<{
      key: string;
      stored: StoredData<unknown>;
      fileId?: string;
    }> = [];
    for (const [key, cached] of this.cache) {
      if (
        cached.kind === "present" &&
        (this.dirtyKeys.has(key) || this.inflightPersists.has(key))
      ) {
        entries.push({ key, stored: cached.value, fileId: cached.fileId });
      }
    }
    return entries;
  }

  /**
   * Immediately persist all dirty keys and wait for in-flight Drive writes.
   * Used after reconcile so memory→Drive copies land before the flow returns.
   */
  async flush(): Promise<void> {
    for (let i = 0; i < 5 && this.dirtyKeys.size > 0; i++) {
      for (const key of [...this.dirtyKeys]) {
        this.debouncers.get(key)?.flush();
      }
      await Promise.allSettled([...this.inflightPersists.values()]);
    }
  }

  /**
   * Cancel scheduled writes and bump generation so in-flight persists no-op
   * before hitting the network when possible. Call before tearing down.
   */
  invalidatePendingWrites(): void {
    this.writeGeneration += 1;
    for (const debounced of this.debouncers.values()) {
      debounced.cancel();
    }
    this.dirtyKeys.clear();
  }

  /** Wait for any in-flight Drive requests to settle. */
  async waitForInflightWrites(): Promise<void> {
    await Promise.allSettled([...this.inflightPersists.values()]);
  }

  private async ensureFileIndex(): Promise<Map<string, string>> {
    if (this.fileIndex) {
      return this.fileIndex;
    }

    if (!this.fileIndexPromise) {
      this.fileIndexPromise = (async () => {
        const files = await listAppDataFiles();
        const index = new Map<string, string>();
        for (const file of files) {
          index.set(file.name, file.id);
        }
        this.fileIndex = index;
        return index;
      })().finally(() => {
        this.fileIndexPromise = null;
      });
    }

    return this.fileIndexPromise;
  }

  private async lookupFileId(fileName: string): Promise<string | undefined> {
    const index = await this.ensureFileIndex();
    return index.get(fileName);
  }

  private setIndexEntry(fileName: string, fileId: string): void {
    if (!this.fileIndex) {
      this.fileIndex = new Map();
    }
    this.fileIndex.set(fileName, fileId);
  }

  private removeFromIndex(fileName: string): void {
    this.fileIndex?.delete(fileName);
  }

  private schedulePersist(key: string): void {
    let debounced = this.debouncers.get(key);
    if (!debounced) {
      debounced = debounce(() => {
        this.startPersist(key);
      }, DRIVE_SETTINGS_WRITE_DEBOUNCE_MS);
      this.debouncers.set(key, debounced);
    }
    debounced();
  }

  private cancelPersist(key: string): void {
    this.debouncers.get(key)?.cancel();
    this.dirtyKeys.delete(key);
  }

  private startPersist(key: string): void {
    if (!this.dirtyKeys.has(key)) {
      return;
    }

    const cached = this.cache.get(key);
    if (cached?.kind !== "present") {
      this.dirtyKeys.delete(key);
      return;
    }

    this.dirtyKeys.delete(key);
    const stored = cached.value;
    const generation = this.writeGeneration;

    const run = async () => {
      await this.persistToDrive(key, stored, generation);
    };

    const previous = this.inflightPersists.get(key) ?? Promise.resolve();
    const next = previous.then(run, run).finally(() => {
      if (this.inflightPersists.get(key) === next) {
        this.inflightPersists.delete(key);
      }
    });
    this.inflightPersists.set(key, next);
  }

  private async persistToDrive(
    key: string,
    stored: StoredData<unknown>,
    generation: number,
  ): Promise<void> {
    if (generation !== this.writeGeneration) {
      return;
    }

    const content = JSON.stringify(stored);
    const fileName = settingsKeyToFileName(key);

    let fileId: string | undefined;
    const cached = this.cache.get(key);
    if (cached?.kind === "present" && cached.fileId) {
      fileId = cached.fileId;
    } else if (cached?.kind !== "missing") {
      fileId = await this.lookupFileId(fileName);
    }

    if (generation !== this.writeGeneration) {
      return;
    }

    try {
      if (fileId) {
        await updateAppDataFile(fileId, content);
      } else {
        const created = await createAppDataFile(fileName, content);
        fileId = created.id;
        this.setIndexEntry(fileName, fileId);
        postSettingsSyncMessage({
          type: "file-id",
          backend: "drive",
          key,
          fileId,
        });
      }
    } catch (error) {
      logError(`Failed to persist settings key "${key}" to Drive`, error);
      if (generation === this.writeGeneration && !this.dirtyKeys.has(key)) {
        const latest = this.cache.get(key);
        if (latest?.kind === "present") {
          this.dirtyKeys.add(key);
          this.schedulePersist(key);
        }
      }
      return;
    }

    if (generation !== this.writeGeneration) {
      return;
    }

    const latest = this.cache.get(key);
    if (latest?.kind === "present" && fileId) {
      this.cache.set(key, { ...latest, fileId });
    }

    if (this.dirtyKeys.has(key)) {
      this.schedulePersist(key);
    }
  }

  private async getExistingForVersion(
    key: string,
  ): Promise<{ version: number; fileId?: string } | null> {
    const cached = this.cache.get(key);
    if (cached?.kind === "present") {
      return { version: cached.value.version, fileId: cached.fileId };
    }
    if (cached?.kind === "missing") {
      return null;
    }

    const current = await this.get(key);
    if (!current) {
      return null;
    }
    const present = this.cache.get(key);
    return {
      version: current.version,
      fileId: present?.kind === "present" ? present.fileId : undefined,
    };
  }
}
