import { createFromSource } from "fumadocs-core/search/server";
import { source } from "@/lib/source";

/** The whole index as one file. Searching happens in the browser. */
export const { staticGET: GET } = createFromSource(source);
export const dynamic = "force-static";
