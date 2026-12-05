"use client";

import { WarningAmber as WarningIcon } from "@mui/icons-material";
import { IconButton } from "@mui/material";
import { useConfirm } from "material-ui-confirm";
import { useCallback } from "react";

import {
  useDriveAccessTokenAvailable,
  useDriveAccessTokenPending,
  useDriveAuthEnabled,
  useLoggedIn,
} from "@/api/auth";
import {
  useEnableGoogleDriveSettings,
  useHasMemorySettingsStored,
} from "@/storage/settings-storage";

/**
 * Warns when settings are only in memory or Drive authorization needs repair.
 */
export default function UnsavedSettingsSyncButton() {
  const loggedIn = useLoggedIn();
  const driveEnabled = useDriveAuthEnabled();
  const driveAccessTokenAvailable = useDriveAccessTokenAvailable();
  const driveAccessTokenPending = useDriveAccessTokenPending();
  const needsReauthorization = driveEnabled && !driveAccessTokenAvailable;
  const hasMemorySettings = useHasMemorySettingsStored();
  const confirm = useConfirm();
  const { enableGoogleDriveSettings, ready } = useEnableGoogleDriveSettings();

  const handleClick = useCallback(() => {
    void (async () => {
      const { confirmed } = await confirm({
        title: "Unsaved settings",
        description: needsReauthorization
          ? "Google Drive access is unavailable. Settings cannot be saved to Google Drive. Re-authorize Google Drive to sync your settings."
          : "You have settings that are not saved to Google Drive. The settings will be lost when you close your browser. Sync to Google Drive?",
        confirmationText: needsReauthorization
          ? "Re-authorize Google Drive"
          : "Sync to drive",
        cancellationText: "Cancel",
        allowClose: true,
      });

      if (!confirmed) {
        return;
      }

      await enableGoogleDriveSettings();
    })();
  }, [confirm, enableGoogleDriveSettings, needsReauthorization]);

  if (
    !loggedIn ||
    driveAccessTokenPending ||
    (!needsReauthorization && (driveEnabled || !hasMemorySettings))
  ) {
    return null;
  }

  return (
    <IconButton
      onClick={handleClick}
      disabled={!ready}
      aria-label="Sync settings to Google Drive"
      color="warning"
    >
      <WarningIcon />
    </IconButton>
  );
}
