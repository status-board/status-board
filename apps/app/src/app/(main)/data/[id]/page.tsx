import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { backTo } from "@/data/back";
import { DataForm } from "@/data/DataForm";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { settings } from "@/lib/settings";

export const metadata: Metadata = { title: "Edit data" };

export default async function EditData({
	params,
	searchParams,
}: PageProps<"/data/[id]">) {
	const { orgId } = await requireMember();
	const { id } = await params;
	const found = await core().datasets.get(orgId, id);
	if (!found) notFound();
	const { valueAt: _, stale: __, ...existing } = found;
	return (
		<>
			<h1 className="mb-8 font-semibold text-3xl">{found.name}</h1>
			<DataForm
				existing={existing}
				back={backTo(await searchParams)}
				origin={settings().url}
				limits={core().limits.values}
			/>
		</>
	);
}
