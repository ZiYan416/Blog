import type { MetadataRoute } from "next";
import { crawlerRules } from "@/features/reader/crawlers";
import { absoluteSiteUrl } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: crawlerRules,
    sitemap: absoluteSiteUrl("/sitemap.xml"),
  };
}
