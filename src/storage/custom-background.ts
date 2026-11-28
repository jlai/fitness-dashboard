"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useDriveAuthEnabled } from "@/api/auth";
import {
  createAppDataFile,
  deleteAppDataFile,
  downloadAppDataFileBlob,
  getAppDataFileByName,
  updateAppDataFile,
} from "@/api/google-drive";

/** Constant (never user supplied): it is interpolated into a Drive query. */
export const CUSTOM_BACKGROUND_FILE_NAME = "images/background.jpg";
export const CUSTOM_BACKGROUND_MAX_DIMENSION = 2160;
export const CUSTOM_BACKGROUND_QUALITY = 0.9;

const QUERY_KEY = ["customBackground"] as const;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function loadCustomBackgroundDataUrl(): Promise<string | null> {
  const existing = await getAppDataFileByName(CUSTOM_BACKGROUND_FILE_NAME);
  if (!existing) {
    return null;
  }
  return blobToDataUrl(await downloadAppDataFileBlob(existing.id));
}

/**
 * The custom background as a data: URL (allowed by the CSP, unlike blob:),
 * or null if none has been uploaded. Only fetches when Drive is enabled and
 * `enabled` is true.
 */
export function useCustomBackgroundUrl(enabled: boolean) {
  const driveEnabled = useDriveAuthEnabled();
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: loadCustomBackgroundDataUrl,
    enabled: enabled && driveEnabled,
    staleTime: Infinity,
  });
}

/** Upload (replace) or delete the single custom background in Drive. */
export function useCustomBackgroundActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  return {
    /** Save the (already converted) JPEG, replacing any existing image. */
    async upload(jpeg: Blob) {
      const existing = await getAppDataFileByName(CUSTOM_BACKGROUND_FILE_NAME);
      if (existing) {
        await updateAppDataFile(existing.id, jpeg, "image/jpeg");
      } else {
        await createAppDataFile(
          CUSTOM_BACKGROUND_FILE_NAME,
          jpeg,
          "image/jpeg",
        );
      }
      await refresh();
    },
    async remove() {
      const existing = await getAppDataFileByName(CUSTOM_BACKGROUND_FILE_NAME);
      if (existing) {
        await deleteAppDataFile(existing.id);
      }
      await refresh();
    },
  };
}
