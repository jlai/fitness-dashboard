import { z } from "zod";

import { BACKGROUND_IMAGES_URL } from "@/config";
import { withBasePath } from "@/config/base-path";
import defaultIndex from "../../public/images/background/index.json";

/** Allow root-relative paths and http(s) URLs only (no `javascript:`, `data:`, etc). */
function isSafeImageUrl(value: string) {
  if (value.startsWith("/")) {
    return !value.startsWith("//");
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const imageUrlSchema = z.string().max(2048).refine(isSafeImageUrl, {
  message: "Must be an http(s) URL or a root-relative path",
});

export const BACKGROUND_IMAGE_ID_PATTERN = /^[a-z0-9-]{1,63}$/;

export const backgroundImageSchema = z.object({
  /** Stored in the user's settings; lowercase letters, numbers and hyphens. */
  id: z.string().regex(BACKGROUND_IMAGE_ID_PATTERN),
  title: z.string().max(100).optional(),
  url: imageUrlSchema,
  /** Smaller image for the picker; falls back to `url`. */
  thumbnailUrl: imageUrlSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
  /** Attribution text, e.g. "Image by Someone from Pixabay". */
  credit: z.string().max(200).optional(),
  /** Page the image came from; http(s) only. */
  sourceUrl: z
    .string()
    .max(2048)
    .refine((value) => !value.startsWith("/") && isSafeImageUrl(value), {
      message: "Must be an http(s) URL",
    })
    .optional(),
});

export const backgroundImagesSchema = z.array(backgroundImageSchema);

export type BackgroundImage = z.infer<typeof backgroundImageSchema>;

function resolveUrl(url: string) {
  return url.startsWith("/") ? withBasePath(url) : url;
}

/**
 * Parse the contents of the background images JSON file. Invalid entries
 * are dropped rather than failing the whole list.
 */
/** Reserved id for the user's uploaded image (stored in Google Drive). */
export const CUSTOM_BACKGROUND_IMAGE_ID = "custom";

export function parseBackgroundImages(json: unknown): BackgroundImage[] {
  if (!Array.isArray(json)) {
    return [];
  }

  const seen = new Set<string>();
  const images: BackgroundImage[] = [];

  for (const entry of json) {
    const result = backgroundImageSchema.safeParse(entry);
    if (
      !result.success ||
      result.data.id === CUSTOM_BACKGROUND_IMAGE_ID ||
      seen.has(result.data.id)
    ) {
      continue;
    }

    seen.add(result.data.id);
    images.push({
      ...result.data,
      url: resolveUrl(result.data.url),
      thumbnailUrl: result.data.thumbnailUrl
        ? resolveUrl(result.data.thumbnailUrl)
        : undefined,
    });
  }

  return images;
}

/** The default choices, served from the public directory (public/images/background). */
export function loadDefaultBackgroundImages(): BackgroundImage[] {
  return parseBackgroundImages(defaultIndex);
}

/**
 * Load the background image choices configured by NEXT_PUBLIC_BACKGROUND_IMAGES_URL,
 * or the bundled defaults when it is not set.
 */
export async function loadBackgroundImages(
  url = BACKGROUND_IMAGES_URL,
): Promise<BackgroundImage[]> {
  if (!url) {
    return loadDefaultBackgroundImages();
  }

  const response = await fetch(resolveUrl(url), { credentials: "omit" });
  if (!response.ok) {
    throw new Error("Unable to load background images");
  }

  return parseBackgroundImages(await response.json());
}
