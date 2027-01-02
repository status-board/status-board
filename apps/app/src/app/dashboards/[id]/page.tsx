import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Editor } from "@/editor/Editor";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";

export const metadata: Metadata = { title: "Edit dashboard" };

export default async function Page({
	params,
	searchParams,
}: PageProps<"/dashboards/[id]">) {
	const { orgId } = await requireMember();
	const { id } = await params;
	const { widget, dataset } = await searchParams;
	const [found, datasets] = await Promise.all([
		core().dashboards.get(orgId, id),
		core().datasets.list(orgId),
	]);
	if (!found) notFound();
	const connect =
		typeof widget === "string" &&
		datasets.some((d) => d.id === dataset) &&
		typeof dataset === "string"
			? { widget, dataset }
			: null;
	return (
		<Editor
			id={id}
			revision={found.revision}
			draft={found.draft}
			published={found.published?.current ?? false}
			datasets={datasets.map(({ id, name, kind }) => ({ id, name, kind }))}
			connect={connect}
		/>
	);
}
