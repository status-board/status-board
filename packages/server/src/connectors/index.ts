import {
	type Secrets,
	type Source,
	type WidgetData,
	widgetData,
} from "@status-board/schema";
import { UserError } from "../errors.ts";
import { readCalendar } from "./calendar.ts";
import { readGithub } from "./github.ts";
import { expectSuccess, type Http } from "./http.ts";
import { readJson } from "./json.ts";
import { checkSites } from "./uptime.ts";

/** The name of the secret that holds a GitHub token. */
export const TOKEN = "token";

type Fetched = Exclude<Source, { type: "fixed" | "push" }>;

export async function fetchJson(
	url: string,
	secrets: Secrets,
	http: Http,
): Promise<unknown> {
	const reply = await http(url, { headers: secrets });
	expectSuccess(reply);
	try {
		return JSON.parse(reply.text);
	} catch (cause) {
		throw new UserError("The reply isn't JSON.", { cause });
	}
}

async function read(
	source: Fetched,
	secrets: Secrets,
	http: Http,
): Promise<WidgetData> {
	switch (source.type) {
		case "json":
			return readJson(
				await fetchJson(source.url, secrets, http),
				source.mapping,
			);
		case "calendar": {
			const reply = await http(source.url, { headers: secrets });
			expectSuccess(reply);
			return readCalendar(reply.text, source.days);
		}
		case "uptime":
			return checkSites(source.sites, http);
		case "github":
			return readGithub(source, secrets[TOKEN], http);
	}
}

/** Gets the data, or throws a `UserError` that says why it couldn't. */
export async function fetchData(
	source: Fetched,
	secrets: Secrets,
	http: Http,
): Promise<WidgetData> {
	try {
		return widgetData.parse(await read(source, secrets, http));
	} catch (cause) {
		if (cause instanceof UserError) throw cause;
		throw new UserError("The reply wasn't what we expected.", { cause });
	}
}
