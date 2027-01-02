import {
	DocsBody,
	DocsDescription,
	DocsPage,
	DocsTitle,
} from "fumadocs-ui/layouts/docs/page";
import components from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { source } from "@/lib/source";

type Props = { params: Promise<{ slug?: string[] }> };

export const dynamicParams = false;
export const generateStaticParams = () => source.generateParams();

async function find({ params }: Props) {
	return source.getPage((await params).slug) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { url, data } = await find(props);
	const { title, description } = data;
	return {
		title: url === "/" ? { absolute: "Status Board docs" } : title,
		description,
		alternates: { canonical: url },
	};
}

export default async function Page(props: Props) {
	const { data } = await find(props);
	const { body: Content, toc } = await data.load();
	return (
		<DocsPage toc={toc}>
			<DocsTitle>{data.title}</DocsTitle>
			<DocsDescription>{data.description}</DocsDescription>
			<DocsBody>
				<Content components={components} />
			</DocsBody>
		</DocsPage>
	);
}
