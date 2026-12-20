import type { MetadataRoute } from "next";
import { site, url } from "./docs/releases";
import { catalog } from "./docs/catalog";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/features",
    "/blogs",
    ...catalog(false).map((topic) => url(topic.slug)),
  ].map((path) => ({ url: site + path }));
}
