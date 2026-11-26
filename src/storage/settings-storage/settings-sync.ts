"use client";

import { logError } from "@/utils/log-error";

import {
  assertValidSettingsKey,
  isStoredDataEnvelope,
  type SettingsStorage,
  type StoredData,
} from "./types";

/**
 * Cross-tab/window sync for settings via BroadcastChannel (same-origin
 * postMessage). Each tab keeps its own in-memory caches, so without this a
 * tab with a stale cache would clobber another tab's newer write when it next
 * saves to Drive.
 *
 * Protocol (last-writer-wins by `updateTime`):
 * - `set`: a tab wrote a key locally. Receivers adopt it if newer than their
 *   copy and drop any pending (older) Drive persist for that key.
 * - `delete`: a tab deleted a key.
 * - `file-id`: a tab created a Drive file; receivers record the id so they
 *   update that file rather than creating a duplicate.
 * - `snapshot-request`: a new tab asks peers for state they hold that it
 *   cannot load itself (Memory contents, unpersisted Drive writes).
 */

export const SETTINGS_SYNC_CHANNEL_NAME = "fitness-dashboard-settings-sync";

export type SettingsSyncBackend = "memory" | "drive";

export type SettingsSyncMessage =
  | {
      type: "set";
      backend: SettingsSyncBackend;
      key: string;
      stored: StoredData<unknown>;
      fileId?: string;
    }
  | { type: "delete"; backend: SettingsSyncBackend; key: string }
  | { type: "file-id"; backend: "drive"; key: string; fileId: string }
  | { type: "snapshot-request" };

/** Storage backends that can accept changes made in another tab. */
export interface SyncableSettingsStorage extends SettingsStorage {
  /** Apply a remote write. Returns true when it replaced the local value. */
  applyRemoteSet(
    key: string,
    stored: StoredData<unknown>,
    fileId?: string,
  ): boolean;
  applyRemoteDelete(key: string): void;
  applyRemoteFileId?(key: string, fileId: string): void;
  /** Entries a newly opened tab can't load on its own. */
  getSnapshotEntries(): Array<{
    key: string;
    stored: StoredData<unknown>;
    fileId?: string;
  }>;
}

type RemoteChangeListener = (
  storage: SettingsStorage,
  stored: StoredData<unknown>,
) => void;

const DRIVE_FILE_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

const targets = new Map<
  SettingsSyncBackend,
  () => SyncableSettingsStorage | undefined
>();
const remoteChangeListeners = new Map<string, Set<RemoteChangeListener>>();

let channel: BroadcastChannel | null | undefined;

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) {
    return channel;
  }
  if (
    typeof window === "undefined" ||
    typeof BroadcastChannel === "undefined"
  ) {
    channel = null;
    return channel;
  }

  channel = new BroadcastChannel(SETTINGS_SYNC_CHANNEL_NAME);
  channel.addEventListener("message", (event: MessageEvent) => {
    handleMessage(event.data);
  });
  channel.postMessage({
    type: "snapshot-request",
  } satisfies SettingsSyncMessage);
  return channel;
}

/** Start listening for changes from other tabs (idempotent, client only). */
export function ensureSettingsSync(): void {
  getChannel();
}

/**
 * Register how to resolve the current storage instance for a backend kind.
 * Resolved per message so replaced singletons are picked up.
 */
export function registerSettingsSyncTarget(
  backend: SettingsSyncBackend,
  resolve: () => SyncableSettingsStorage | undefined,
): void {
  targets.set(backend, resolve);
  ensureSettingsSync();
}

/** Notify when another tab's write replaces the local value for `key`. */
export function onRemoteSettingsChange(
  key: string,
  listener: RemoteChangeListener,
): () => void {
  let listeners = remoteChangeListeners.get(key);
  if (!listeners) {
    listeners = new Set();
    remoteChangeListeners.set(key, listeners);
  }
  listeners.add(listener);
  ensureSettingsSync();
  return () => {
    listeners.delete(listener);
  };
}

export function postSettingsSyncMessage(message: SettingsSyncMessage): void {
  const ch = getChannel();
  if (!ch) {
    return;
  }
  try {
    ch.postMessage(message);
  } catch (error) {
    logError("Failed to broadcast settings change", error);
  }
}

function isValidKey(key: unknown): key is string {
  if (typeof key !== "string") {
    return false;
  }
  try {
    assertValidSettingsKey(key);
    return true;
  } catch {
    return false;
  }
}

function isValidBackend(value: unknown): value is SettingsSyncBackend {
  return value === "memory" || value === "drive";
}

function isValidFileId(value: unknown): value is string {
  return typeof value === "string" && DRIVE_FILE_ID_PATTERN.test(value);
}

/** Validate untrusted message shape before acting on it. */
export function parseSettingsSyncMessage(
  value: unknown,
): SettingsSyncMessage | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const msg = value as Record<string, unknown>;

  switch (msg.type) {
    case "snapshot-request":
      return { type: "snapshot-request" };
    case "set": {
      if (
        !isValidBackend(msg.backend) ||
        !isValidKey(msg.key) ||
        !isStoredDataEnvelope(msg.stored) ||
        (msg.fileId !== undefined && !isValidFileId(msg.fileId))
      ) {
        return null;
      }
      return {
        type: "set",
        backend: msg.backend,
        key: msg.key,
        stored: msg.stored,
        fileId: msg.fileId as string | undefined,
      };
    }
    case "delete":
      if (!isValidBackend(msg.backend) || !isValidKey(msg.key)) {
        return null;
      }
      return { type: "delete", backend: msg.backend, key: msg.key };
    case "file-id":
      if (
        msg.backend !== "drive" ||
        !isValidKey(msg.key) ||
        !isValidFileId(msg.fileId)
      ) {
        return null;
      }
      return {
        type: "file-id",
        backend: "drive",
        key: msg.key,
        fileId: msg.fileId,
      };
    default:
      return null;
  }
}

/** Exported for tests. */
export function handleSettingsSyncMessage(data: unknown): void {
  handleMessage(data);
}

function handleMessage(data: unknown): void {
  const message = parseSettingsSyncMessage(data);
  if (!message) {
    return;
  }

  try {
    if (message.type === "snapshot-request") {
      respondToSnapshotRequest();
      return;
    }

    const storage = targets.get(message.backend)?.();
    if (!storage) {
      return;
    }

    switch (message.type) {
      case "set":
        if (
          storage.applyRemoteSet(message.key, message.stored, message.fileId)
        ) {
          for (const listener of remoteChangeListeners.get(message.key) ?? []) {
            listener(storage, message.stored);
          }
        }
        break;
      case "delete":
        // Atoms keep showing their current value; deletes only happen while
        // switching backends, which reloads every blob anyway.
        storage.applyRemoteDelete(message.key);
        break;
      case "file-id":
        storage.applyRemoteFileId?.(message.key, message.fileId);
        break;
    }
  } catch (error) {
    logError("Failed to apply settings change from another tab", error);
  }
}

function respondToSnapshotRequest(): void {
  for (const [backend, resolve] of targets) {
    const storage = resolve();
    if (!storage) {
      continue;
    }
    for (const entry of storage.getSnapshotEntries()) {
      postSettingsSyncMessage({ type: "set", backend, ...entry });
    }
  }
}

/** Close the channel and clear registrations — for unit tests only. */
export function resetSettingsSyncForTests(): void {
  channel?.close();
  channel = undefined;
  targets.clear();
  remoteChangeListeners.clear();
}
