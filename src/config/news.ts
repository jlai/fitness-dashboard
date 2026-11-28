/** Configured news embed; only HTTP(S) URLs can be framed. */
export function getNewsIframeUrl() {
  const value = process.env.NEXT_PUBLIC_NEWS_IFRAME_URL?.trim();
  if (!value) return undefined;

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
