import type { DataKind } from "@status-board/schema";
import type { Metadata } from "next";
import Link from "next/link";
import { backTo } from "@/data/back";
import { DataForm } from "@/data/DataForm";
import { KINDS } from "@/editor/names";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { settings } from "@/lib/settings";

export const metadata: Metadata = { title: "New data" };

export default async function NewData({
	searchParams,
}: PageProps<"/data/new">) {
	const { orgId } = await requireMember();
	const query = await searchParams;
	const { kind } = query;
	const back = backTo(query);
	const { limits } = core();
	const usage = await limits.usage(orgId, "datasets");
	if (usage?.full) {
		return (
			<>
				<h1 className="font-semibold text-3xl">New data</h1>
				<p className="mt-3 leading-relaxed">{usage.full}</p>
				<p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-brand">
					{back && (
						<Link
							href={`/dashboards/${back.board}`}
							className="hover:underline"
						>
							Back to the dashboard
						</Link>
					)}
					<Link href="/data" className="hover:underline">
						See all data
					</Link>
				</p>
			</>
		);
	}
	return (
		<>
			<h1 className="mb-8 font-semibold text-3xl">New data</h1>
			<DataForm
				{...(typeof kind === "string" &&
					Object.hasOwn(KINDS, kind) && { kind: kind as DataKind })}
				back={back}
				origin={settings().url}
				limits={limits.values}
			/>
		</>
	);
}
