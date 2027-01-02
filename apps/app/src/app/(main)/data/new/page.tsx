import type { DataKind } from "@status-board/schema";
import type { Metadata } from "next";
import { backTo } from "@/data/back";
import { DataForm } from "@/data/DataForm";
import { KINDS } from "@/editor/names";
import { settings } from "@/lib/settings";

export const metadata: Metadata = { title: "New data" };

export default async function NewData({
	searchParams,
}: PageProps<"/data/new">) {
	const query = await searchParams;
	const { kind } = query;
	return (
		<>
			<h1 className="mb-8 font-semibold text-3xl">New data</h1>
			<DataForm
				{...(typeof kind === "string" &&
					Object.hasOwn(KINDS, kind) && { kind: kind as DataKind })}
				back={backTo(query)}
				origin={settings().url}
			/>
		</>
	);
}
