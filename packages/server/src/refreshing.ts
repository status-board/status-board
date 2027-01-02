import type { Pool } from "pg";
import { OUR_FAULT } from "./datasets.ts";
import { count } from "./report.ts";
import { ONLINE_FOR } from "./screens.ts";

const MINUTE = 60_000;
/** Data that has waited this long isn't just a slow source. */
const TOO_LONG = 10 * MINUTE;
/** Shorter waits are normal when a server has a lot to do. */
const A_WHILE = 5 * MINUTE;
/** Anyone can ask, so the database is only asked once in this time. */
const KEEP = 15_000;

export type Refreshing = {
	/** Screens that are on now. */
	screens: number;
	/** Fetched datasets of the teams that have a screen on. */
	datasets: number;
	/** How many of those failed the last time because of their source. */
	failing: number;
	/** How many of those failed the last time because of us. */
	broken: number;
	/** Since when the one that waits longest has been due. */
	due: Date | null;
	/** When any dataset was last tried, and when before the last ten minutes. */
	tried: Date | null;
	triedBefore: Date | null;
};

/**
 * Whether data doesn't reach the screens that are on, because of us. Data that
 * nobody looks at waits, which is fine, so being late isn't enough. Right after
 * the first screen of the day comes on, everything is.
 */
export function isStuck(found: Refreshing, now: number): boolean {
	const { screens, datasets, broken, due, tried, triedBefore } = found;
	if (screens === 0) return false;
	// One dataset can have a problem of its own. This many is a problem of ours.
	if (broken > 0 && broken * 4 >= datasets) return true;
	if (!due || now - due.getTime() < TOO_LONG) return false;
	const stopped = !tried || now - tried.getTime() > TOO_LONG;
	// The server was at work a while ago and this was already waiting then.
	const behind =
		!!triedBefore && triedBefore.getTime() - due.getTime() > A_WHILE;
	return stopped || behind;
}

// A dataset that is being refreshed looks as if it's due in a minute. So that a
// refresh that never ends still shows, this goes by the last time it worked.
// After a failure, the next try says when the last one was: see `nextWait`.
const LOOK = `
	WITH online AS (
		SELECT "orgId" FROM "Screen" WHERE "lastSeenAt" > $1::timestamptz - $2 * interval '1 ms'
	), fetched AS (
		SELECT
			"orgId" IN (SELECT "orgId" FROM online) AS watched,
			failures > 0 AS failed,
			coalesce(error = $4, false) AS ours,
			CASE WHEN failures = 0
				THEN least("nextRefreshAt", "valueAt" + "refreshSeconds" * interval '1 s')
				ELSE "nextRefreshAt"
			END AS due,
			CASE WHEN failures = 0
				THEN "valueAt"
				ELSE "nextRefreshAt" - interval '1 s' * least(
					"refreshSeconds" * 2 ^ least(failures, 10),
					greatest(3600, "refreshSeconds")
				)
			END AS tried
		FROM "Dataset" WHERE "nextRefreshAt" IS NOT NULL
	)
	SELECT
		(SELECT count(*)::int FROM online) AS screens,
		count(*) FILTER (WHERE watched)::int AS datasets,
		count(*) FILTER (WHERE watched AND failed AND NOT ours)::int AS failing,
		count(*) FILTER (WHERE watched AND ours)::int AS broken,
		min(due) FILTER (WHERE watched) AS due,
		max(tried) AS tried,
		max(tried) FILTER (WHERE tried < $1::timestamptz - $3 * interval '1 ms') AS "triedBefore"
	FROM fetched`;

export function createHealth(pool: Pool) {
	let asked = Number.NEGATIVE_INFINITY;
	let answer: Promise<boolean> | undefined;

	async function look(now: number): Promise<boolean> {
		const { rows } = await pool.query<Refreshing>(LOOK, [
			new Date(now),
			ONLINE_FOR,
			TOO_LONG,
			OUR_FAULT,
		]);
		const [found] = rows;
		if (!found) throw new Error("The query always returns a row.");
		const stuck = isStuck(found, now);
		const { screens, datasets, failing, broken } = found;
		count("screens", { screens, datasets, failing, broken, stuck });
		return !stuck;
	}

	return {
		/** Whether the screens that are on get their data. */
		refreshing(): Promise<boolean> {
			const now = Date.now();
			if (!answer || now - asked > KEEP) {
				asked = now;
				answer = look(now);
			}
			return answer;
		},
	};
}
