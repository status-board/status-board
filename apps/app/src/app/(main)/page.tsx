import { datasetOf } from "@status-board/schema";
import type { Metadata } from "next";
import Link from "next/link";
import { TvPreview } from "@/components/TvPreview";
import { Empty, ListTitle } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { refreshAfter } from "@/lib/refresh";
import { NewDashboard } from "./NewDashboard";

export const metadata: Metadata = { title: "Dashboards" };

export default async function Dashboards() {
	const { orgId } = await requireMember();
	refreshAfter();
	const [dashboards, usage] = await Promise.all([
		core().dashboards.list(orgId),
		core().limits.usage(orgId, "dashboards"),
	]);
	const ids = new Set(
		dashboards.flatMap((d) =>
			d.draft.widgets.map(datasetOf).filter((id) => id !== undefined),
		),
	);
	const { data } = await core().datasets.values(orgId, [...ids]);

	if (dashboards.length === 0) {
		return (
			<Empty title="Make your first dashboard">
				<p>
					Put numbers, charts and lists on a grid, then send it to a screen. The
					example comes with made-up data, so you can see how the parts fit.
				</p>
				<div className="flex flex-wrap gap-3">
					<NewDashboard from="example" kind="primary">
						Start with the example
					</NewDashboard>
					<NewDashboard from="blank">Start empty</NewDashboard>
				</div>
			</Empty>
		);
	}

	return (
		<>
			<ListTitle
				title="Dashboards"
				usage={usage}
				add={
					<NewDashboard from="blank" kind="primary">
						New dashboard
					</NewDashboard>
				}
			/>
			<ul className="mt-8 grid gap-x-10 gap-y-12 md:grid-cols-2">
				{dashboards.map((d) => (
					<li key={d.id} className="relative">
						<div className="@container" inert>
							<TvPreview dashboard={d.draft} data={data} />
						</div>
						<Link
							href={`/dashboards/${d.id}`}
							className="mt-4 block font-semibold text-lg after:absolute after:inset-0 hover:underline"
						>
							{d.name}
						</Link>
					</li>
				))}
			</ul>
		</>
	);
}
