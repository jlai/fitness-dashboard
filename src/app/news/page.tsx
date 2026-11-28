import { Typography } from "@mui/material";
import type { Metadata } from "next";

import { getNewsIframeUrl } from "@/config/news";

export const metadata: Metadata = { title: "News" };

export default function NewsPage() {
  const url = getNewsIframeUrl();

  return (
    <section className="news-page flex flex-1">
      {url ? (
        <iframe
          src={url}
          title="News"
          referrerPolicy="no-referrer"
          className="min-h-0 w-full flex-1 border-0"
        />
      ) : (
        <Typography>News is currently unavailable.</Typography>
      )}
    </section>
  );
}
