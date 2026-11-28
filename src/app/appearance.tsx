"use client";

import { useQuery } from "@tanstack/react-query";
import { useMediaQuery } from "@mui/material";
import { usePathname } from "next/navigation";
import { atom, useAtomValue } from "jotai";
import { unwrap } from "jotai/utils";
import { useEffect } from "react";

import {
  CUSTOM_BACKGROUND_IMAGE_ID,
  loadBackgroundImages,
} from "@/config/background-images";
import { pendingRememberMeChoiceAtom, useLoggedIn } from "@/api/auth";
import { useCustomBackgroundUrl } from "@/storage/custom-background";
import {
  backgroundColorAtom,
  backgroundTransparentCenterAtom,
  backgroundImageAtom,
  backgroundImageBlurAtom,
  backgroundImageGrayscaleAtom,
  backgroundImageLightenAtom,
  backgroundImageSepiaAtom,
} from "@/storage/settings";
import { isDarkColor, isHexColor } from "@/utils/colors";

// unwrap() yields undefined while settings are loading instead of suspending.
const loadedBackgroundColorAtom = unwrap(backgroundColorAtom, (prev) => prev);
const loadedTransparentCenterAtom = unwrap(
  backgroundTransparentCenterAtom,
  (prev) => prev,
);
const loadedBackgroundImageAtom = unwrap(backgroundImageAtom, (prev) => prev);
const loadedBlurAtom = unwrap(backgroundImageBlurAtom, (prev) => prev);
const loadedGrayscaleAtom = unwrap(
  backgroundImageGrayscaleAtom,
  (prev) => prev,
);
const loadedLightenAtom = unwrap(backgroundImageLightenAtom, (prev) => prev);
const loadedSepiaAtom = unwrap(backgroundImageSepiaAtom, (prev) => prev);

// Same gradient as the body in globals.css (adapts to light/dark mode).
const DEFAULT_BACKGROUND =
  "linear-gradient(to bottom, transparent, rgb(var(--background-end-rgb))) rgb(var(--background-start-rgb))";

export type BackgroundFilterKey = "blur" | "grayscale" | "lighten" | "sepia";

/** Unsaved slider values, applied immediately while a slider is being dragged. */
export const backgroundFilterPreviewAtom = atom<
  Partial<Record<BackgroundFilterKey, number>>
>({});

/** Clamp a stored filter value; ignores anything that is not a finite number. */
function clampFilter(value: number | undefined, max: number, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(0, value))
    : fallback;
}

export function useBackgroundImages() {
  return useQuery({
    queryKey: ["backgroundImages"],
    queryFn: () => loadBackgroundImages(),
    staleTime: Infinity,
  });
}

/** Background color and the MUI color mode that keeps text readable on it. */
export function useAppearanceColor() {
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const storedColor = useAtomValue(loadedBackgroundColorAtom);

  const color = isHexColor(storedColor) ? storedColor : undefined;

  let mode: "light" | "dark" = prefersDarkMode ? "dark" : "light";
  if (color) {
    mode = isDarkColor(color) ? "dark" : "light";
  }

  return { color, mode };
}

/**
 * Applies the background color/image to the document body. With an image,
 * the color is used for the main content area so that it stays readable.
 */
export function AppearanceEffect() {
  const { color, mode } = useAppearanceColor();
  const pathname = usePathname();
  const transparentCenterSetting = useAtomValue(loadedTransparentCenterAtom);
  const loggedIn = useLoggedIn();
  const pendingRememberMeChoice = useAtomValue(pendingRememberMeChoiceAtom);
  // The login page at "/" needs an opaque center so the login box is readable.
  const showingLogin = !loggedIn || pendingRememberMeChoice;
  const transparent =
    !(showingLogin && pathname === "/") &&
    (transparentCenterSetting === "all" ||
      (transparentCenterSetting === "dashboard" && pathname === "/"));
  const imageId = useAtomValue(loadedBackgroundImageAtom);
  const preview = useAtomValue(backgroundFilterPreviewAtom);
  const storedBlur = useAtomValue(loadedBlurAtom);
  const storedGrayscale = useAtomValue(loadedGrayscaleAtom);
  const storedLighten = useAtomValue(loadedLightenAtom);
  const storedSepia = useAtomValue(loadedSepiaAtom);
  const blur = clampFilter(preview.blur ?? storedBlur, 20);
  const grayscale = clampFilter(preview.grayscale ?? storedGrayscale, 100);
  const lighten = clampFilter(preview.lighten ?? storedLighten, 100);
  const sepia = clampFilter(preview.sepia ?? storedSepia, 100);
  const images = useBackgroundImages().data;
  const isCustom = imageId === CUSTOM_BACKGROUND_IMAGE_ID;
  const customUrl = useCustomBackgroundUrl(isCustom).data;
  const imageUrl = isCustom
    ? (customUrl ?? undefined)
    : imageId
      ? images?.find((image) => image.id === imageId)?.url
      : undefined;

  useEffect(() => {
    const { body, documentElement } = document;

    if (imageUrl) {
      body.classList.add("has-background-image");
      body.classList.toggle("has-transparent-center", transparent);
      body.style.background = "";
      // The image is drawn by a fixed layer (see globals.css) so that filters
      // apply to the image only, not the page content.
      documentElement.style.setProperty(
        "--app-background-image",
        `url(${JSON.stringify(imageUrl)})`,
      );
      documentElement.style.setProperty("--app-background-blur", `${blur}px`);
      documentElement.style.setProperty(
        "--app-background-filter",
        `blur(${blur}px) grayscale(${grayscale}%) sepia(${sepia}%)`,
      );
      documentElement.style.setProperty(
        "--app-background-lighten",
        String(lighten / 100),
      );
      // Backing for bars that the transparent center would let the image
      // show through.
      documentElement.style.setProperty(
        "--app-bar-background",
        mode === "dark" ? "#121212" : "#ffffff",
      );
      documentElement.style.setProperty(
        "--app-content-background",
        transparent ? "transparent" : (color ?? DEFAULT_BACKGROUND),
      );
    } else {
      body.classList.remove("has-background-image");
      body.classList.remove("has-transparent-center");
      // Replaces the default gradient
      body.style.background = color ?? "";
    }

    body.style.color =
      color || imageUrl ? (mode === "dark" ? "#fff" : "#000") : "";

    return () => {
      body.classList.remove("has-background-image");
      body.classList.remove("has-transparent-center");
      body.style.background = "";
      body.style.color = "";
      documentElement.style.removeProperty("--app-content-background");
      documentElement.style.removeProperty("--app-bar-background");
      documentElement.style.removeProperty("--app-background-image");
      documentElement.style.removeProperty("--app-background-blur");
      documentElement.style.removeProperty("--app-background-filter");
      documentElement.style.removeProperty("--app-background-lighten");
    };
  }, [blur, color, transparent, grayscale, lighten, imageUrl, mode, sepia]);

  return null;
}
