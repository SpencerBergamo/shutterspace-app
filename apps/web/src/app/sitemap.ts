import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

const paths = ["", "/about", "/support", "/contact", "/privacy", "/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.map((path) => ({ url: `${site.url}${path}` }));
}
