import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass, Empty } from "@/components/ui";
import { refreshName, SOURCES } from "@/data/names";
import { KINDS } from "@/editor/names";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { refreshAfter } from "@/lib/refresh";

export const metadata: Metadata = { title: "Data" };

export default async function Data() {
	const { orgId } = await requireMember();
	refreshAfter();
	const datasets = await core().datasets.list(orgId);
	const add = (
		<Link href="/data/new" className={buttonClass("primary")}>
			New data
		</Link>
	);
	if (datasets.length === 0) {
		return (
			<Empty title="Connect your data">
				<p>
					Widgets draw the data you connect here. Fetch it from an address, a
					calendar or GitHub, send it from a script, or type it in.
				</p>
				{add}
			</Empty>
		);
	}
	return (
		<>
			<div className="flex flex-wrap items-center justify-between gap-4">
				<h1 className="font-semibold text-3xl">Data</h1>
				{add}
			</div>
			<ul className="mt-8 divide-y divide-line border-line border-y">
				{datasets.map((d) => (
					<li
						key={d.id}
						className="relative grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[2fr_1fr_2fr]"
					>
						<Link
							href={`/data/${d.id}`}
							className="font-semibold after:absolute after:inset-0 hover:underline"
						>
							{d.name}
						</Link>
						<span className="text-muted">{KINDS[d.kind]}</span>
						{d.error ? (
							<span className="text-alert">{d.error}</span>
						) : (
							<span className="text-muted">
								{SOURCES[d.source.type].name}
								{d.source.type === "push" && !d.value
									? ", nothing received yet"
									: d.source.type !== "push" && d.source.type !== "fixed"
										? `, ${refreshName(d.refreshSeconds).toLowerCase()}`
										: ""}
							</span>
						)}
					</li>
				))}
			</ul>
		</>
	);
}
