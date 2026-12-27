import type { Metadata } from "next";
import { site } from "./docs/releases";

export function pageMetadata(
  path: string,
  title: string,
  description: string,
  archived = false,
): Metadata {
  const url = new URL(path, site).href;
  const images = [
    {
      url: "/og.png",
      width: 1920,
      height: 1080,
      type: "image/png",
      alt: "Traceora developer tools",
    },
  ];
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(archived ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: "Traceora",
      url,
      title,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      creator: "@xuhaib_x9",
      title,
      description,
      images,
    },
  };
}
