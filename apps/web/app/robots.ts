import type { MetadataRoute } from "next";
import { site } from "./docs/releases";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/private/" },
    sitemap: site + "/sitemap.xml",
  };
}
