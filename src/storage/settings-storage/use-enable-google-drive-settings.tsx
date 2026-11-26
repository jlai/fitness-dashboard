"use client";

import { useCallback } from "react";
import { useConfirm } from "material-ui-confirm";

import { useGoogleDriveAuthorization } from "@/api/drive-authorization";
import { runWithErrorToaster } from "@/components/toast";
import { ConflictDetails } from "./conflict-details";
import type { SettingsKeyDiff } from "./diff-settings";
import type { SettingsStorageKey } from "./keys";
import {
  reconcileMemoryAndDriveOnEnable,
  settingsStorageKeyLabel,
} from "./reconcile-on-drive-enable";

/**
 * Authorize Drive (separate encrypted refresh token), then merge Memory ↔ Drive
 * settings. One conflict dialog covers every key that exists on both sides.
 */
export function useEnableGoogleDriveSettings() {
  const confirm = useConfirm();
  const { authorizeGoogleDrive, ready } = useGoogleDriveAuthorization();

  const enableGoogleDriveSettings = useCallback(async () => {
    await runWithErrorToaster(async () => {
      await authorizeGoogleDrive();

      await reconcileMemoryAndDriveOnEnable({
        resolveConflicts: async (
          conflictingKeys: SettingsStorageKey[],
          diffs: SettingsKeyDiff<SettingsStorageKey>[],
        ) => {
          const labels = conflictingKeys
            .map(settingsStorageKeyLabel)
            .join(", ");
          const { confirmed } = await confirm({
            title: "Settings already exist in Google Drive",
            description: (
              <>
                These settings exist both in this browser and in Google Drive:{" "}
                {labels}. Which version should be kept for all of them?
                <ConflictDetails diffs={diffs} />
              </>
            ),
            confirmationText: "Keep this browser",
            cancellationText: "Keep Google Drive",
            allowClose: true,
          });

          return confirmed ? "memory" : "drive";
        },
      });
    }, "Failed to enable Google Drive settings");
  }, [confirm, authorizeGoogleDrive]);

  return { enableGoogleDriveSettings, ready };
}
