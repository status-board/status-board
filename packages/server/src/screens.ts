import { datasetOf, type ScreenState } from "@status-board/schema";
import { hashToken, newCode, newToken } from "./crypto.ts";
import type { Dashboards } from "./dashboards.ts";
import type { Datasets } from "./datasets.ts";
import { UserError } from "./errors.ts";
import type { Limiter } from "./limits.ts";
import type { Db } from "./prisma/db.ts";
import { about } from "./report.ts";

type Row = NonNullable<
	Awaited<ReturnType<ReturnType<Db["orm"]["public"]["Screen"]["all"]>["first"]>>
>;

const CODE_LIFETIME = 15 * 60_000;
/** Anyone can ask for a code, so one place can't have more than this at a time. */
const CODES_PER_ADDRESS = 30;
/** Addresses can be faked, so this keeps the table small whatever happens. */
const CODES = 10_000;
/** Screens ask every few seconds, and a write each time would add up. */
const SEEN_EVERY = 30_000;
export const ONLINE_FOR = 90_000;

export function createScreens(
	db: Db,
	dashboards: Dashboards,
	datasets: Datasets,
	limiter: Limiter,
) {
	const model = db.orm.public.Screen;
	const pairings = db.orm.public.Pairing;

	async function mustOwn(orgId: string, dashboardId: string | null) {
		if (dashboardId && !(await dashboards.get(orgId, dashboardId))) {
			throw new UserError("That dashboard no longer exists.");
		}
	}

	const cleanName = (name: string) => {
		const clean = name.trim().slice(0, 80);
		if (!clean) throw new UserError("Give the screen a name.");
		return clean;
	};

	/** The code a new screen shows. The same screen keeps its code until it expires. */
	async function pair(
		tokenHash: string,
		address: string | null,
	): Promise<ScreenState> {
		const now = new Date();
		const existing = await pairings.where({ tokenHash }).first();
		if (existing && existing.expiresAt > now) {
			return { state: "pairing", code: existing.code };
		}
		await pairings.where((p) => p.expiresAt.lte(now)).deleteAll();
		const [all, here] = await Promise.all([
			pairings.aggregate((a) => ({ count: a.count() })),
			address === null
				? { count: 0 }
				: pairings.where({ address }).aggregate((a) => ({ count: a.count() })),
		]);
		if (all.count >= CODES || here.count >= CODES_PER_ADDRESS) {
			return { state: "busy" };
		}
		const code = newCode();
		await pairings.create({
			code,
			tokenHash,
			address,
			expiresAt: new Date(now.getTime() + CODE_LIFETIME),
		});
		return { state: "pairing", code };
	}

	/** What a screen that was added should show. */
	async function show(screen: Row): Promise<ScreenState> {
		const { orgId, dashboardId, lastSeenAt } = screen;
		const now = Date.now();
		if (!lastSeenAt || now - lastSeenAt.getTime() > SEEN_EVERY) {
			await model
				.where({ id: screen.id })
				.updateFirst({ lastSeenAt: new Date(now) });
		}
		const dashboard =
			dashboardId && (await dashboards.published(orgId, dashboardId));
		if (!dashboard) return { state: "empty", screen: screen.name };
		const ids = new Set(
			dashboard.widgets.map(datasetOf).filter((id) => id !== undefined),
		);
		const values = await datasets.values(orgId, [...ids]);
		return { state: "showing", screen: screen.name, dashboard, ...values };
	}

	return {
		async list(orgId: string) {
			const rows = await model
				.where({ orgId })
				.orderBy((s) => s.createdAt.asc())
				.all();
			return rows.map(({ id, name, dashboardId, lastSeenAt }) => ({
				id,
				name,
				dashboardId: dashboardId ?? undefined,
				lastSeenAt: lastSeenAt ?? undefined,
				online:
					lastSeenAt !== null && Date.now() - lastSeenAt.getTime() < ONLINE_FOR,
			}));
		},

		/** Adds the screen that is showing this code. */
		async add(
			orgId: string,
			input: { code: string; name: string; dashboardId: string | null },
		): Promise<string> {
			const name = cleanName(input.name);
			await mustOwn(orgId, input.dashboardId);
			const code = input.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
			return limiter.addOne(orgId, "screens", async (tx) => {
				const pairing = await tx.orm.public.Pairing.where({ code })
					.forUpdate()
					.first();
				if (!pairing || pairing.expiresAt <= new Date()) {
					throw new UserError(
						"No screen is showing that code. Check it, or reload the screen for a new one.",
					);
				}
				await tx.orm.public.Pairing.where({ code }).deleteFirst();
				const screen = await tx.orm.public.Screen.create({
					orgId,
					name,
					dashboardId: input.dashboardId,
					tokenHash: pairing.tokenHash,
				});
				return screen.id;
			});
		},

		/** Adds a screen that opens with a link. Returns the token for the link. */
		async addLink(
			orgId: string,
			input: { name: string; dashboardId: string | null },
		): Promise<string> {
			const name = cleanName(input.name);
			await mustOwn(orgId, input.dashboardId);
			const token = newToken();
			await limiter.addOne(orgId, "screens", (tx) =>
				tx.orm.public.Screen.create({
					orgId,
					name,
					dashboardId: input.dashboardId,
					tokenHash: hashToken(token),
				}),
			);
			return token;
		},

		async update(
			orgId: string,
			id: string,
			input: { name: string; dashboardId: string | null },
		): Promise<void> {
			const name = cleanName(input.name);
			await mustOwn(orgId, input.dashboardId);
			await model
				.where({ orgId, id })
				.updateFirst({ name, dashboardId: input.dashboardId });
		},

		/** The screen goes back to showing a code. */
		async remove(orgId: string, id: string): Promise<void> {
			await model.where({ orgId, id }).deleteFirst();
		},

		/** What the screen that holds this token should show now. */
		async state(
			token: string,
			address: string | null = null,
		): Promise<ScreenState> {
			const tokenHash = hashToken(token);
			const screen = await model.where({ tokenHash }).first();
			if (!screen) return pair(tokenHash, address);
			return about({ screen: screen.id }, () => show(screen));
		},
	};
}

export type Screens = ReturnType<typeof createScreens>;
