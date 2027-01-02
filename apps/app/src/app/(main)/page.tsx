import { datasetOf } from "@status-board/schema";
import type { Metadata } from "next";
import Link from "next/link";
import { createDashboard } from "@/app/actions";
import { TvPreview } from "@/components/TvPreview";
import { Button, Empty } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { refreshAfter } from "@/lib/refresh";

export const metadata: Metadata = { title: "Dashboards" };

const blank = createDashboard.bind(null, "blank");
const example = createDashboard.bind(null, "example");

export default async function Dashboards() {
	const { orgId } = await requireMember();
	refreshAfter();
	const dashboards = await core().dashboards.list(orgId);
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
				<form className="flex flex-wrap gap-3">
					<Button type="submit" kind="primary" formAction={example}>
						Start with the example
					</Button>
					<Button type="submit" formAction={blank}>
						Start empty
					</Button>
				</form>
			</Empty>
		);
	}

	return (
		<>
			<div className="flex flex-wrap items-center justify-between gap-4">
				<h1 className="font-semibold text-3xl">Dashboards</h1>
				<form action={blank}>
					<Button type="submit" kind="primary">
						New dashboard
					</Button>
				</form>
			</div>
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
