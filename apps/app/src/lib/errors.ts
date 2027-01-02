import { type Details, report } from "@status-board/server/report";
import type { Instrumentation } from "next";

/** Pages whose address holds an id of ours. Other addresses can hold tokens. */
const ID_IN: Record<string, "dataset" | "dashboard"> = {
	data: "dataset",
	dashboards: "dashboard",
};

function idIn(path: string): Details {
	const [, page = "", id] =
		path.match(/^\/(\w+)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\b/) ??
		[];
	const name = ID_IN[page];
	return name ? { [name]: id } : {};
}

/** Called by Next.js for every request that ends in an error. */
export const requestFailed: Instrumentation.onRequestError = (
	error,
	{ path, method },
	{ routePath, routeType },
) => {
	const digest =
		error instanceof Error && "digest" in error ? String(error.digest) : "";
	report("request_failed", error, {
		method,
		route: routePath,
		type: routeType,
		...idIn(path),
		...(/^\d+(@E\d+)?$/.test(digest) && { digest }),
	});
};

/**
 * Next.js prints the whole error before it calls the function above, and so do
 * some libraries. That would record it twice, with a message that can quote
 * addresses, tokens or data. This leaves the first to the function above, and
 * cleans the rest.
 */
export function tidyErrors() {
	// What the database driver adds would hide our own code otherwise.
	Error.stackTraceLimit = 30;
	const write = console.error;
	console.error = (...args: unknown[]) => {
		const error = args.find((arg) => arg instanceof Error);
		if (!error) return write(...args);
		if (new Error().stack?.includes(".onRequestError ")) return;
		report("unexpected_error", error);
	};
}
