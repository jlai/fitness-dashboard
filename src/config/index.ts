import dayjs from "dayjs";
import DOMPurify from "dompurify";
import { withBasePath } from "./base-path";

export { BASE_PATH, withBasePath } from "./base-path";

export function requiredVar(value?: string) {
  if (!value) {
    throw new Error(`Environment variable missing`);
  }
  return value;
}

function sanitizeHtml(htmlString: string | undefined) {
  if (!htmlString) {
    return undefined;
  }

  const purifier = DOMPurify();

  return purifier.isSupported
    ? purifier.sanitize(htmlString, { RETURN_TRUSTED_TYPE: true })
    : "foo";
}

export const GOOGLE_HEALTH_API_URL =
  process.env.NEXT_PUBLIC_GOOGLE_HEALTH_API_URL ??
  "https://health.googleapis.com";

export let GOOGLE_OAUTH_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID?.trim() || "";

export async function loadGoogleClientId() {
  if (GOOGLE_OAUTH_CLIENT_ID) return GOOGLE_OAUTH_CLIENT_ID;

  const response = await fetch(withBasePath("/auth/config"));
  if (!response.ok) throw new Error("Unable to load Google client ID");

  const config = await response.json();
  if (
    typeof config?.googleClientId !== "string" ||
    !config.googleClientId.trim()
  ) {
    throw new Error("Missing Google client ID");
  }

  GOOGLE_OAUTH_CLIENT_ID = config.googleClientId.trim();
  return GOOGLE_OAUTH_CLIENT_ID;
}

/** URL for MapLibre style JSON (usually contains API key) */
export const MAPLIBRE_STYLE_URL = process.env.NEXT_PUBLIC_MAPLIBRE_STYLE_URL;

/** Name of the dashboard */
export const WEBSITE_NAME =
  process.env.NEXT_PUBLIC_WEBSITE_NAME ?? "Fitness Dashboard";

/** URL for person or company hosting the dashboard */
export const HOST_WEBSITE_NAME = process.env.NEXT_PUBLIC_HOST_WEBSITE_NAME;

/** Link to person or company hosting the dashboard */
export const HOST_WEBSITE_LINK =
  process.env.NEXT_PUBLIC_HOST_WEBSITE_LINK ?? "";

/** Link to contact info page */
export const CONTACT_INFO_LINK =
  process.env.NEXT_PUBLIC_CONTACT_INFO_LINK ?? HOST_WEBSITE_LINK ?? "";

/** Link to privacy policy */
export const PRIVACY_POLICY_LINK = process.env.NEXT_PUBLIC_PRIVACY_POLICY_LINK;

/** Link to terms of service */
export const TOS_LINK = process.env.NEXT_PUBLIC_TOS_LINK;

/** Link to what's new page */
export const WHATS_NEW_LINK =
  process.env.NEXT_PUBLIC_WHATS_NEW_LINK?.trim() || "/news";

/**
 * ISO8601 timestamp of when the what's new content was last updated.
 * Used to show a badge until the user opens the account menu.
 */
export const WHATS_NEW_UPDATED = (() => {
  const value = process.env.NEXT_PUBLIC_WHATS_NEW_UPDATED?.trim();
  return value && !Number.isNaN(Date.parse(value)) ? value : undefined;
})();

/** Link to survey */
export const SURVEY_LINK = process.env.NEXT_PUBLIC_SURVEY_LINK;

/**
 * ISO8601 date range to show survey, e.g. 2024-05-01/2024-05-07
 * If time is not provided, uses the (local) start of day.
 * Does not support repeating intervals.
 */
export const SURVEY_DATE_RANGE = ((value: string | undefined) => {
  if (!value) {
    return undefined;
  }

  const [startDate, endDate] = value.split("/");
  return [dayjs(startDate), dayjs(endDate)];
})(process.env.NEXT_PUBLIC_SURVEY_DATE_RANGE);

/** URL to send anonymous analytics */
export const ANALYTICS_PING_URL = process.env.NEXT_PUBLIC_ANALYTICS_PING_URL;

/** Extra content security script-src URLs (space-separated) */
export const EXTRA_CSP_SCRIPT_SRC =
  process.env.NEXT_PUBLIC_CSP_EXTRA_SCRIPT_SRC;

/** Site notice to warn about API issues, etc */
export const SITE_NOTICE_HTML = process.env.NEXT_PUBLIC_SITE_NOTICE_HTML;

/** Show developer settings and other debug UI. Inlined at build time. */
export const DEV_MODE_ENABLED = process.env.NEXT_PUBLIC_DEV_MODE === "true";

/**
 * URL (or root-relative path) of a .json file listing background image choices:
 * `[{ "id": "forest", "url": "https://...", "thumbnailUrl": "...", "title": "Forest", "tags": ["nature"] }]`
 * Image settings are hidden when this is not set. Inlined at build time.
 */
export const BACKGROUND_IMAGES_URL =
  process.env.NEXT_PUBLIC_BACKGROUND_IMAGES_URL?.trim() || undefined;

/** Date-templated puzzle image and metadata endpoints. */
export const PUZZLE_IMAGE_URL =
  process.env.NEXT_PUBLIC_PUZZLE_IMAGE_URL?.trim() || undefined;
export const PUZZLE_IMAGE_METADATA_URL =
  process.env.NEXT_PUBLIC_PUZZLE_IMAGE_METADATA_URL?.trim() || undefined;
