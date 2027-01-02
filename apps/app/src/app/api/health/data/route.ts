import { report } from "@status-board/server/report";
import { core } from "@/lib/core";

export const dynamic = "force-dynamic";

/**
 * For an uptime check: whether the screens that are on get their data. Nothing
 * should restart a server because of this one. See docs/monitoring.md.
 */
export async function GET() {
	const ok = await core()
		.health.refreshing()
		.catch((error) => {
			report("request_failed", error, { route: "/api/health/data" });
			return false;
		});
	return Response.json(
		{ ok },
		{ status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
	);
}
