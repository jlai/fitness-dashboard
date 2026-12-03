import { StyleSpecification } from "react-map-gl/maplibre";

import { MAPLIBRE_STYLE_URL } from "@/config";

import opentopomapStyle from "./opentopomap.json";
import openstreetmapStyle from "./openstreetmap.json";

/** OpenFreeMap styles used for "white", "light" and "dark" when no style URL is configured. */
const OPENFREEMAP_STYLE_URLS: Record<string, string> = {
  white: "https://tiles.openfreemap.org/styles/positron",
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

const ALL_MAP_STYLE_OPTIONS: Array<{
  id: string;
  label: string;
}> = [
  {
    id: "white",
    label: "Faded",
  },
  {
    id: "light",
    label: "Light",
  },
  {
    id: "dark",
    label: "Dark",
  },
  {
    id: "openstreetmap",
    label: "OpenStreetMap",
  },
  {
    id: "opentopomap",
    label: "OpenTopoMap",
  },
];

export const MAP_STYLE_OPTIONS = ALL_MAP_STYLE_OPTIONS;

/** The style id to show as selected for a stored preference. */
export function resolveMapStyleId(name: string): string {
  return MAP_STYLE_OPTIONS.some(({ id }) => id === name)
    ? name
    : MAP_STYLE_OPTIONS[0].id;
}

export function getMapStyle(name: string): string | StyleSpecification {
  const id = resolveMapStyleId(name);
  switch (id) {
    case "light":
    case "white":
    case "dark":
      return (
        MAPLIBRE_STYLE_URL?.replace("{STYLE}", id) ?? OPENFREEMAP_STYLE_URLS[id]
      );
    case "openstreetmap":
      return openstreetmapStyle as StyleSpecification;
    default:
      return opentopomapStyle as StyleSpecification;
  }
}
