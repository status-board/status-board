import type { Source, WidgetData } from "@status-board/schema";
import type { Http } from "./http.ts";

type Site = Extract<Source, { type: "uptime" }>["sites"][number];
type Item = Extract<WidgetData, { kind: "status" }>["items"][number];

const SLOW = 3000;

async function check({ name, url }: Site, http: Http): Promise<Item> {
	try {
		const { status, milliseconds } = await http(url, { readBody: false });
		if (status >= 400)
			return { name, state: "down", detail: `Error ${status}` };
		const detail =
			milliseconds < 1000
				? `${milliseconds} ms`
				: `${(milliseconds / 1000).toFixed(1)} s`;
		return { name, state: milliseconds > SLOW ? "warning" : "ok", detail };
	} catch {
		return { name, state: "down", detail: "No answer" };
	}
}

export async function checkSites(
	sites: Site[],
	http: Http,
): Promise<WidgetData> {
	const items = await Promise.all(
		sites.map(async (site) => {
			const first = await check(site, http);
			// One lost connection isn't an outage.
			return first.state === "down" ? check(site, http) : first;
		}),
	);
	return { kind: "status", items };
}
