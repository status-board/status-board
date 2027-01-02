import type { MetadataRoute } from "next";
import { SITE } from "./links";

export default function sitemap(): MetadataRoute.Sitemap {
	return [{ url: SITE }];
}
