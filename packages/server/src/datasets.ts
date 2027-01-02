import {
	isFetched,
	REFRESH_SECONDS,
	type Secrets,
	type Source,
	secrets as secretsFormat,
	source as sourceFormat,
	sourceKind,
	type WidgetData,
	widgetData,
} from "@status-board/schema";
import { z } from "zod";
import type { Http } from "./connectors/http.ts";
import { fetchData, fetchJson } from "./connectors/index.ts";
import { hashToken, newToken, type Vault } from "./crypto.ts";
import type { Dashboards } from "./dashboards.ts";
import { UserError } from "./errors.ts";
import type { Limiter } from "./limits.ts";
import type { Db } from "./prisma/db.ts";
import { about, report } from "./report.ts";

export const datasetInput = z.object({
	name: z.string().trim().min(1, "Give the data a name").max(80),
	source: sourceFormat,
	/** Leave out to keep the saved ones. */
	secrets: secretsFormat.optional(),
	refreshSeconds: z
		.number()
		.refine((s) => (REFRESH_SECONDS as readonly number[]).includes(s))
		.default(300),
});

export type DatasetInput = z.input<typeof datasetInput>;

type Row = NonNullable<
	Awaited<
		ReturnType<ReturnType<Db["orm"]["public"]["Dataset"]["all"]>["first"]>
	>
>;

/** Long enough for the slowest source to answer. */
const LEASE = 60_000;
const HOUR = 3_600_000;
const MAX_PUSH = 256 * 1024;

/** What people see when it isn't their source that failed, but us. */
export const OUR_FAULT = "Something went wrong on our side.";

export type Refreshed = {
	/** `failed` is a source that doesn't work, and `broken` is a mistake of ours. */
	outcome: "worked" | "failed" | "broken";
	/** When it should have started, and when it did. */
	due: number;
	began: number;
};

/**
 * Whether a refresh failed because of us. A source that is down, or answers with
 * something odd, is a `UserError`. But one that our own code tripped over isn't
 * the fault of the source. An error with a code comes from Node.js, about a bad
 * address for example.
 */
export function isOurs(error: unknown): boolean {
	if (!(error instanceof UserError)) return true;
	const { cause } = error;
	return (
		(cause instanceof TypeError || cause instanceof ReferenceError) &&
		!("code" in cause)
	);
}

/** Where a source sends its secrets. Null if it has none to send. */
function destination(source: Source): string | null {
	if (source.type === "json" || source.type === "calendar") {
		return new URL(source.url).origin;
	}
	return source.type === "github" ? "https://api.github.com" : null;
}

/** Waits longer after each failure, so a broken source isn't asked all day. */
export function nextWait(refreshSeconds: number, failures: number): number {
	const usual = refreshSeconds * 1000;
	return Math.min(usual * 2 ** Math.min(failures, 10), Math.max(HOUR, usual));
}

/** Since when the data is too old to trust, or undefined while it's fine. */
export function staleSince(
	type: Source["type"],
	refreshSeconds: number,
	valueAt: Date | null,
	now: number,
): Date | undefined {
	if (!valueAt || !isFetched(type)) return undefined;
	const allowed = refreshSeconds * 2000 + LEASE;
	return now - valueAt.getTime() > allowed ? valueAt : undefined;
}

export function createDatasets(
	db: Db,
	vault: Vault,
	http: Http,
	dashboards: Dashboards,
	limiter: Limiter,
) {
	const model = db.orm.public.Dataset;

	const openSecrets = (row: Row): Secrets =>
		row.secrets ? secretsFormat.parse(vault.open(row.secrets, row.id)) : {};

	function describe(row: Row) {
		const source = sourceFormat.parse(row.source);
		return {
			id: row.id,
			name: row.name,
			source,
			kind: sourceKind(source),
			refreshSeconds: row.refreshSeconds,
			/** Names only. The values never leave the server. */
			secretNames: Object.keys(openSecrets(row)),
			hasPushToken: row.pushHash !== null,
			value: row.value === null ? undefined : widgetData.parse(row.value),
			valueAt: row.valueAt ?? undefined,
			error: row.error ?? undefined,
			stale: staleSince(
				source.type,
				row.refreshSeconds,
				row.valueAt,
				Date.now(),
			),
		};
	}

	/**
	 * Saved secrets only go to the site they were entered for. Otherwise someone
	 * could read them by pointing the dataset at a site of their own.
	 */
	function secretsFor(
		row: Row | null,
		next: Source,
		given: Secrets | undefined,
	): Secrets {
		if (given) return destination(next) ? given : {};
		if (!row?.secrets) return {};
		const before = destination(sourceFormat.parse(row.source));
		const after = destination(next);
		if (!after) return {};
		if (before !== after) {
			throw new UserError(
				"The address is for another site now, so enter the headers again.",
			);
		}
		return openSecrets(row);
	}

	const find = async (orgId: string, id: string) => {
		const row = await model.where({ orgId, id }).first();
		if (!row) throw new UserError("That data no longer exists.");
		return row;
	};

	/** What a change to the source resets. */
	function starting(source: Source) {
		return {
			source,
			value: source.type === "fixed" ? source.data : null,
			valueAt: source.type === "fixed" ? new Date() : null,
			nextRefreshAt: isFetched(source.type) ? new Date() : null,
			error: null,
			failures: 0,
		};
	}

	async function refresh(row: Row): Promise<Refreshed["outcome"]> {
		const source = sourceFormat.parse(row.source);
		if (source.type === "fixed" || source.type === "push") return "worked";
		// Skips the answer if the dataset was changed or deleted meanwhile.
		const current = model.where({ id: row.id, revision: row.revision });
		try {
			const value = await fetchData(source, openSecrets(row), http);
			await current.updateFirst({
				value,
				valueAt: new Date(),
				error: null,
				failures: 0,
				nextRefreshAt: new Date(Date.now() + nextWait(row.refreshSeconds, 0)),
			});
			return "worked";
		} catch (error) {
			const ours = isOurs(error);
			if (ours) report("refresh_failed", error, { dataset: row.id });
			const failures = row.failures + 1;
			try {
				await current.updateFirst({
					error: ours ? OUR_FAULT : (error as UserError).message,
					failures,
					nextRefreshAt: new Date(
						Date.now() + nextWait(row.refreshSeconds, failures),
					),
				});
			} catch (again) {
				// The database is away. If that is why it failed, it's reported already.
				throw ours ? error : again;
			}
			return ours ? "broken" : "failed";
		}
	}

	/** Takes the dataset that has waited longest, if one is due. */
	const claim = () =>
		db.transaction(async (tx) => {
			const row = await tx.orm.public.Dataset.where((d) =>
				d.nextRefreshAt.lte(new Date()),
			)
				.orderBy((d) => d.nextRefreshAt.asc())
				.forUpdate({ skipLocked: true })
				.first();
			if (!row) return null;
			// If this server stops halfway, another one tries again after this.
			await tx.orm.public.Dataset.where({ id: row.id }).updateFirst({
				nextRefreshAt: new Date(Date.now() + LEASE),
			});
			return row;
		});

	return {
		async list(orgId: string) {
			const rows = await model
				.where({ orgId })
				.orderBy((d) => d.name.asc())
				.all();
			return rows.map(describe);
		},

		async get(orgId: string, id: string) {
			const row = await model.where({ orgId, id }).first();
			return row && describe(row);
		},

		/** Fetches without saving, so that people can check what they typed. */
		async tryOut(
			orgId: string,
			input: Pick<DatasetInput, "source" | "secrets">,
			id?: string,
		): Promise<WidgetData> {
			const source = sourceFormat.parse(input.source);
			if (source.type === "fixed") return source.data;
			if (source.type === "push") {
				throw new UserError("Nothing to fetch. This data is sent to us.");
			}
			const row = id ? await find(orgId, id) : null;
			return fetchData(source, secretsFor(row, source, input.secrets), http);
		},

		/** The whole reply of an address, for finding the right parts in it. */
		async look(
			orgId: string,
			input: { url: string; secrets?: Secrets | undefined },
			id?: string,
		): Promise<unknown> {
			const row = id ? await find(orgId, id) : null;
			const source: Source = {
				type: "json",
				url: input.url,
				mapping: { kind: "number", value: "" },
			};
			return fetchJson(input.url, secretsFor(row, source, input.secrets), http);
		},

		async create(orgId: string, input: DatasetInput): Promise<string> {
			const { name, source, secrets, refreshSeconds } =
				datasetInput.parse(input);
			const kept = secretsFor(null, source, secrets);
			limiter.checkRefresh({ source, refreshSeconds });
			return limiter.addOne(orgId, "datasets", async (tx) => {
				const row = await tx.orm.public.Dataset.create({
					orgId,
					name,
					refreshSeconds,
					...starting(source),
				});
				if (Object.keys(kept).length > 0) {
					// The id is part of the encryption, so the row has to exist first.
					await tx.orm.public.Dataset.where({ id: row.id }).updateFirst({
						secrets: vault.seal(kept, row.id),
					});
				}
				return row.id;
			});
		},

		async update(
			orgId: string,
			id: string,
			input: DatasetInput,
		): Promise<void> {
			const { name, source, secrets, refreshSeconds } =
				datasetInput.parse(input);
			const row = await find(orgId, id);
			const before = sourceFormat.parse(row.source);
			const kept = secretsFor(row, source, secrets);
			limiter.checkRefresh(
				{ source, refreshSeconds },
				{ source: before, refreshSeconds: row.refreshSeconds },
			);
			// A new name shouldn't empty the widgets until the next refresh.
			const sameSource =
				secrets === undefined &&
				JSON.stringify(before) === JSON.stringify(source);
			await model.where({ orgId, id }).updateFirst({
				name,
				refreshSeconds,
				secrets: Object.keys(kept).length > 0 ? vault.seal(kept, id) : null,
				revision: row.revision + 1,
				...(sameSource
					? { nextRefreshAt: isFetched(source.type) ? new Date() : null }
					: starting(source)),
				...(source.type !== "push" && { pushHash: null }),
			});
		},

		async remove(orgId: string, id: string): Promise<void> {
			const names = await dashboards.using(orgId, id);
			if (names.length > 0) {
				throw new UserError(
					`${names.join(", ")} still ${names.length === 1 ? "uses" : "use"} this data. Remove it there and publish first.`,
				);
			}
			await model.where({ orgId, id }).deleteFirst();
		},

		/** Replaces any earlier token. This is the only time it can be read. */
		async createPushToken(orgId: string, id: string): Promise<string> {
			const row = await find(orgId, id);
			if (sourceFormat.parse(row.source).type !== "push") {
				throw new UserError("This data isn't sent to us, we fetch it.");
			}
			const token = `sb_push_${newToken()}`;
			await model
				.where({ orgId, id })
				.updateFirst({ pushHash: hashToken(token) });
			return token;
		},

		/** Saves data sent with a push token. False if the token is unknown. */
		async push(token: string, body: unknown): Promise<boolean> {
			const row = await model
				.where({ pushHash: hashToken(token) })
				.select("id", "orgId", "source")
				.first();
			if (!row) return false;
			const source = sourceFormat.parse(row.source);
			if (source.type !== "push") return false;
			await limiter.takePush(row.orgId);
			if (typeof body !== "object" || body === null || Array.isArray(body)) {
				throw new UserError("Send a JSON object.");
			}
			const parsed = widgetData.safeParse({ kind: source.kind, ...body });
			if (!parsed.success) {
				const [issue] = parsed.error.issues;
				throw new UserError(
					[issue?.path.join("."), issue?.message].filter(Boolean).join(": "),
				);
			}
			if (parsed.data.kind !== source.kind) {
				throw new UserError(
					`This data has to be of the kind "${source.kind}".`,
				);
			}
			if (JSON.stringify(parsed.data).length > MAX_PUSH) {
				throw new UserError("Send at most 256 KB.");
			}
			await model
				.where({ id: row.id })
				.updateFirst({ value: parsed.data, valueAt: new Date() });
			return true;
		},

		/** The latest values of some datasets, for drawing a dashboard. */
		async values(orgId: string, ids: string[]) {
			const data: Record<string, WidgetData> = {};
			const stale: Record<string, string> = {};
			if (ids.length === 0) return { data, stale };
			const rows = await model
				.where({ orgId })
				.where((d) => d.id.in(ids))
				.all();
			for (const row of rows) {
				if (row.value === null) continue;
				data[row.id] = await about({ dataset: row.id }, async () =>
					widgetData.parse(row.value),
				);
				const { type } = sourceFormat.parse(row.source);
				const since = staleSince(
					type,
					row.refreshSeconds,
					row.valueAt,
					Date.now(),
				);
				if (since) stale[row.id] = since.toISOString();
			}
			return { data, stale };
		},

		/** Refreshes one dataset that is due. False when there are none. */
		async refreshNext(done?: (refreshed: Refreshed) => void): Promise<boolean> {
			const row = await claim();
			if (!row) return false;
			const began = Date.now();
			const outcome = await about({ dataset: row.id }, () => refresh(row));
			done?.({ outcome, due: row.nextRefreshAt?.getTime() ?? began, began });
			return true;
		},
	};
}

export type Datasets = ReturnType<typeof createDatasets>;
