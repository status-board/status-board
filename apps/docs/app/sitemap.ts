import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { source } from "@/lib/source";

export default function sitemap(): MetadataRoute.Sitemap {
	return source.getPages().map(({ url }) => ({ url: new URL(url, SITE).href }));
}
