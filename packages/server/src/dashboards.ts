import {
	type Dashboard,
	dashboard as dashboardFormat,
	datasetOf,
	FORMAT_VERSION,
	publishProblems,
} from "@status-board/schema";
import { ConflictError, UserError } from "./errors.ts";
import type { Limiter } from "./limits.ts";
import type { Db } from "./prisma/db.ts";

/** Adds the defaults of settings that are newer than the saved copy. */
const read = (saved: unknown): Dashboard => dashboardFormat.parse(saved);

const same = (a: Dashboard, b: Dashboard) =>
	JSON.stringify(a) === JSON.stringify(b);

/** How many versions are listed at a time. */
export const VERSIONS = 30;

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Adds a version. The caller holds the lock on the dashboard. */
async function addVersion(
	tx: Transaction,
	dashboardId: string,
	content: Dashboard,
	publishedBy: string,
	last: { number: number } | null,
): Promise<number> {
	const number = (last?.number ?? 0) + 1;
	await tx.orm.public.DashboardVersion.create({
		dashboardId,
		number,
		content,
		publishedBy,
	});
	return number;
}

export const blankDashboard = (name: string): Dashboard =>
	dashboardFormat.parse({
		formatVersion: FORMAT_VERSION,
		name,
		grid: { columns: 6, rows: 4 },
		widgets: [],
	});

export function createDashboards(db: Db, limiter: Limiter) {
	const model = db.orm.public.Dashboard;
	const versions = db.orm.public.DashboardVersion;

	const newest = (dashboardId: string) =>
		versions
			.where({ dashboardId })
			.orderBy((v) => v.number.desc())
			.first();

	async function mustOwn(orgId: string, id: string) {
		if (!(await model.where({ orgId, id }).select("id").first())) {
			throw new UserError("That dashboard no longer exists.");
		}
	}

	return {
		async list(orgId: string) {
			const rows = await model
				.where({ orgId })
				.orderBy((d) => d.updatedAt.desc())
				.all();
			return rows.map(({ id, name, draft, updatedAt }) => ({
				id,
				name,
				updatedAt,
				draft: read(draft),
			}));
		},

		async create(orgId: string, draft: Dashboard): Promise<string> {
			const content = dashboardFormat.parse(draft);
			const row = await limiter.addOne(orgId, "dashboards", (tx) =>
				tx.orm.public.Dashboard.create({
					orgId,
					name: content.name,
					draft: content,
				}),
			);
			return row.id;
		},

		async get(orgId: string, id: string) {
			const row = await model.where({ orgId, id }).first();
			if (!row) return null;
			const published = await newest(id);
			const draft = read(row.draft);
			return {
				id,
				revision: row.revision,
				draft,
				published: published && {
					number: published.number,
					at: published.createdAt,
					/** Whether the screens already show what is in the editor. */
					current: same(read(published.content), draft),
				},
			};
		},

		/** Returns the new revision, to send with the next save. */
		async save(
			orgId: string,
			id: string,
			revision: number,
			draft: Dashboard,
		): Promise<number> {
			const content = dashboardFormat.parse(draft);
			const row = await model.where({ orgId, id, revision }).updateFirst({
				name: content.name,
				draft: content,
				revision: revision + 1,
			});
			if (row) return row.revision;
			if (await model.where({ orgId, id }).first()) throw new ConflictError();
			throw new UserError("That dashboard no longer exists.");
		},

		/** Makes the saved draft the version that screens show. */
		publish(
			orgId: string,
			id: string,
			revision: number,
			userId: string,
		): Promise<number> {
			return db.transaction(async (tx) => {
				// The lock gives two people who publish at once their own numbers.
				const row = await tx.orm.public.Dashboard.where({ orgId, id })
					.forUpdate()
					.first();
				if (!row) throw new UserError("That dashboard no longer exists.");
				if (row.revision !== revision) throw new ConflictError();
				const content = read(row.draft);
				const [problem] = publishProblems(content);
				if (problem) {
					throw new UserError("Some widgets aren't finished yet.");
				}
				const last = await tx.orm.public.DashboardVersion.where({
					dashboardId: id,
				})
					.select("number")
					.orderBy((v) => v.number.desc())
					.first();
				return addVersion(tx, id, content, userId, last);
			});
		},

		/**
		 * The published versions, newest first and without their content. Starts
		 * below the version `before`, to get the next part of a long list.
		 */
		async versions(orgId: string, id: string, before?: number) {
			await mustOwn(orgId, id);
			const all = versions.where({ dashboardId: id });
			const rows = await (before === undefined
				? all
				: all.where((v) => v.number.lt(before))
			)
				.select("number", "createdAt", "publishedBy")
				.orderBy((v) => v.number.desc())
				.limit(VERSIONS + 1)
				.all();
			return {
				versions: rows
					.slice(0, VERSIONS)
					.map(({ number, createdAt, publishedBy }) => ({
						number,
						at: createdAt,
						publishedBy,
					})),
				more: rows.length > VERSIONS,
			};
		},

		async version(orgId: string, id: string, number: number) {
			await mustOwn(orgId, id);
			const row = await versions.where({ dashboardId: id, number }).first();
			if (!row) throw new UserError("That version no longer exists.");
			const content = read(row.content);
			const ids = content.widgets.map(datasetOf).filter((d) => d !== undefined);
			const found = ids.length
				? await db.orm.public.Dataset.where({ orgId })
						.where((d) => d.id.in(ids))
						.select("id")
						.all()
				: [];
			const left = new Set(found.map((d) => d.id));
			return {
				content,
				/** How many widgets draw data that was deleted since. */
				withoutData: ids.filter((d) => !left.has(d)).length,
			};
		},

		/**
		 * Shows an earlier version on the screens again, as a new version. The
		 * draft follows along, unless that would lose changes that were never
		 * published. Widgets without their data don't stop it: an empty widget is
		 * better than a broken screen.
		 */
		restore(
			orgId: string,
			id: string,
			revision: number,
			number: number,
			userId: string,
		) {
			return db.transaction(async (tx) => {
				const row = await tx.orm.public.Dashboard.where({ orgId, id })
					.forUpdate()
					.first();
				if (!row) throw new UserError("That dashboard no longer exists.");
				if (row.revision !== revision) throw new ConflictError();
				const all = tx.orm.public.DashboardVersion.where({ dashboardId: id });
				const earlier = await all.where({ number }).first();
				const last = await all.orderBy((v) => v.number.desc()).first();
				if (!earlier || !last) {
					throw new UserError("That version no longer exists.");
				}
				const content = read(earlier.content);
				const added = await addVersion(tx, id, content, userId, last);
				const draft = read(row.draft);
				if (same(draft, content)) {
					return { number: added, revision, draftKept: false };
				}
				if (!same(draft, read(last.content))) {
					return { number: added, revision, draftKept: true };
				}
				await tx.orm.public.Dashboard.where({ id }).updateFirst({
					name: content.name,
					draft: content,
					revision: revision + 1,
				});
				return { number: added, revision: revision + 1, draftKept: false };
			});
		},

		async remove(orgId: string, id: string): Promise<void> {
			await model.where({ orgId, id }).deleteFirst();
		},

		/** What screens show. Null until the first publish. */
		async published(orgId: string, id: string): Promise<Dashboard | null> {
			if (!(await model.where({ orgId, id }).first())) return null;
			const version = await newest(id);
			return version && read(version.content);
		},

		/** The names of the dashboards that draw a dataset, now or once published. */
		async using(orgId: string, datasetId: string): Promise<string[]> {
			const rows = await model.where({ orgId }).all();
			const names: string[] = [];
			for (const row of rows) {
				const version = await newest(row.id);
				const copies = [row.draft, version?.content].filter(Boolean).map(read);
				if (
					copies.some((c) => c.widgets.some((w) => datasetOf(w) === datasetId))
				) {
					names.push(row.name);
				}
			}
			return names;
		},
	};
}

export type Dashboards = ReturnType<typeof createDashboards>;
