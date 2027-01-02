import { isFetched, type Source } from "@status-board/schema";
import { TooManyError, UserError } from "./errors.ts";
import type { Db } from "./prisma/db.ts";

export type Limits = {
	/** How many of these a team can have. */
	dashboards: number;
	datasets: number;
	screens: number;
	/** The shortest time between refreshes that people can choose, in seconds. */
	refreshSeconds: number;
	/** How often a team can send data, for all of its datasets together. */
	pushesPerMinute: number;
};

/**
 * What a team gets in the free beta of the hosted version. Lower numbers only
 * stop teams from adding more: what they have keeps working.
 */
export const BETA_LIMITS: Limits = {
	dashboards: 10,
	datasets: 25,
	screens: 10,
	refreshSeconds: 60,
	pushesPerMinute: 60,
};

export type Usage = {
	used: number;
	limit: number;
	/** What to tell people when they can't add more. */
	full: string | null;
};

type Counted = "dashboards" | "datasets" | "screens";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const MINUTE = 60_000;

const fullMessage = (what: Counted, limit: number) =>
	`The free beta has room for ${limit} ${what} per team. ${
		what === "screens" ? "Remove" : "Delete"
	} one to add another.`;

async function count(orm: Db["orm"], orgId: string, what: Counted) {
	const { Dashboard, Dataset, Screen } = orm.public;
	const team = { orgId };
	const { used } = await (what === "dashboards"
		? Dashboard.where(team).aggregate((a) => ({ used: a.count() }))
		: what === "datasets"
			? Dataset.where(team).aggregate((a) => ({ used: a.count() }))
			: Screen.where(team).aggregate((a) => ({ used: a.count() })));
	return used;
}

/** Without limits, as on a server of your own, everything here says yes. */
export function createLimiter(db: Db, limits: Limits | null) {
	return {
		/** Null without limits. */
		values: limits,

		/** How much a team has. Null without limits. */
		async usage(orgId: string, what: Counted): Promise<Usage | null> {
			if (!limits) return null;
			const limit = limits[what];
			const used = await count(db.orm, orgId, what);
			return {
				used,
				limit,
				full: used >= limit ? fullMessage(what, limit) : null,
			};
		},

		/** Runs `add`, which makes one of these, if the team has room for it. */
		addOne<T>(
			orgId: string,
			what: Counted,
			add: (tx: Tx) => Promise<T>,
		): Promise<T> {
			return db.transaction(async (tx) => {
				if (limits) {
					// Held until the transaction ends, so that two requests at once
					// can't both count the same last free place.
					await tx.execute(
						tx.raw
							.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${what} ${orgId}`}, 0))`
							.affectedCount()
							.build(),
					);
					if ((await count(tx.orm, orgId, what)) >= limits[what]) {
						throw new UserError(fullMessage(what, limits[what]));
					}
				}
				return add(tx);
			});
		},

		/** Data that was already refreshed this often may stay that way. */
		checkRefresh(
			next: { source: Source; refreshSeconds: number },
			before?: { source: Source; refreshSeconds: number },
		): void {
			if (!limits || !isFetched(next.source.type)) return;
			if (next.refreshSeconds >= limits.refreshSeconds) return;
			if (
				before &&
				isFetched(before.source.type) &&
				before.refreshSeconds <= next.refreshSeconds
			) {
				return;
			}
			throw new UserError(
				`The free beta can't refresh data more often than every ${limits.refreshSeconds} seconds.`,
			);
		},

		/**
		 * Counts one push. A team can send a minute's worth at once, and gets it
		 * back bit by bit. One row per team in the database keeps track, because
		 * requests can reach different servers.
		 */
		async takePush(orgId: string): Promise<void> {
			if (!limits) return;
			const each = Math.ceil(MINUTE / limits.pushesPerMinute);
			// Halfway between the last push that fits and the first that doesn't,
			// because the clocks of simultaneous requests differ a little.
			const room = MINUTE - each / 2;
			const ms = (n: number) => `${n} milliseconds`;
			const { affectedRows } = await db.execute(
				db.raw.sql`
					INSERT INTO "PushLimit" AS p ("orgId", "usedUntil")
					VALUES (${orgId}, now() + ${ms(each)}::interval)
					ON CONFLICT ("orgId") DO UPDATE
					SET "usedUntil" = greatest(p."usedUntil", now()) + ${ms(each)}::interval
					WHERE p."usedUntil" < now() + ${ms(room)}::interval`
					.affectedCount()
					.build(),
			);
			if (affectedRows > 0) return;
			const row = await db.orm.public.PushLimit.where({ orgId }).first();
			const wait = (row?.usedUntil.getTime() ?? 0) + each - MINUTE - Date.now();
			throw new TooManyError(
				`The free beta takes data ${limits.pushesPerMinute} times a minute per team. Wait a moment, then send it again.`,
				Math.max(1, Math.ceil(wait / 1000)),
			);
		},
	};
}

export type Limiter = ReturnType<typeof createLimiter>;
