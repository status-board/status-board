import { loader } from "fumadocs-core/source";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";
import { defineDocs } from "fumadocs-mdx/macro";

const docs = defineDocs({
	dir: "content",
	docs: { schema: pageSchema },
	meta: { schema: metaSchema },
});

export const source = loader(docs.toFumadocsSource(), { baseUrl: "/" });
