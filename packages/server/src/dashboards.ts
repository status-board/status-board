import {
	type Dashboard,
	dashboard as dashboardFormat,
	datasetOf,
	FORMAT_VERSION,
	publishProblems,
} from "@status-board/schema";
import { UserError } from "./errors.ts";
import type { Db } from "./prisma/db.ts";

/** Adds the defaults of settings that are newer than the saved copy. */
const read = (saved: unknown): Dashboard => dashboardFormat.parse(saved);

export class ConflictError extends UserError {
	override name = "ConflictError";
	constructor() {
		super("Someone else changed this dashboard. Reload to see their version.");
	}
}

export const blankDashboard = (name: string): Dashboard =>
	dashboardFormat.parse({
		formatVersion: FORMAT_VERSION,
		name,
		grid: { columns: 6, rows: 4 },
		widgets: [],
	});

export function createDashboards(db: Db) {
	const model = db.orm.public.Dashboard;
	const versions = db.orm.public.DashboardVersion;

	const newest = (dashboardId: string) =>
		versions
			.where({ dashboardId })
			.orderBy((v) => v.number.desc())
			.first();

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
			const row = await model.create({
				orgId,
				name: content.name,
				draft: content,
			});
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
					current:
						JSON.stringify(read(published.content)) === JSON.stringify(draft),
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
					.orderBy((v) => v.number.desc())
					.first();
				const number = (last?.number ?? 0) + 1;
				await tx.orm.public.DashboardVersion.create({
					dashboardId: id,
					number,
					content,
					publishedBy: userId,
				});
				return number;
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
