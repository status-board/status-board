/**
 * What the server writes down about itself. On Vercel each line is JSON, which
 * its logs can search. Anywhere else it is text for people to read. Nothing is
 * sent anywhere.
 *
 * Messages of errors are left out, because they can quote addresses, tokens and
 * data. The kind of error and where it happened are enough to find the cause.
 */

const EVENTS = {
	request_failed: "Couldn't answer a request",
	refresh_failed: "Couldn't refresh data",
	connection_lost: "Lost a connection to the database",
	unexpected_error: "Something went wrong",
};

export type Details = {
	method?: string | undefined;
	/** The pattern, such as `/reset/[token]`, and never the real path. */
	route?: string | undefined;
	/** What was running: a page, a route, an action or the proxy. */
	type?: string | undefined;
	screen?: string | undefined;
	dataset?: string | undefined;
	dashboard?: string | undefined;
	/** The number that Next.js shows to the person who got the error. */
	digest?: string | undefined;
};

// The app is built in several parts, and each part has a copy of this file.
const shared = globalThis as {
	statusBoardErrors?: {
		reported: WeakSet<object>;
		details: WeakMap<object, Details>;
	};
};
shared.statusBoardErrors ??= {
	reported: new WeakSet(),
	details: new WeakMap(),
};
const { reported, details: known } = shared.statusBoardErrors;

const isObject = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

/** Remembers what an error is about, for when it gets reported further up. */
export async function about<T>(
	details: Details,
	work: () => Promise<T>,
): Promise<T> {
	try {
		return await work();
	} catch (error) {
		if (isObject(error)) known.set(error, { ...details, ...known.get(error) });
		throw error;
	}
}

const FRAME = /^\s+at .*(?::\d+:\d+\)?|\(<anonymous>\)|\(native\))$/;
const MAX_FRAMES = 20;

/**
 * Where it happened: the first few places, and then only our own code. Leaves
 * out the message, which the stack starts with.
 */
function frames({ stack, message }: Error): string[] {
	if (typeof stack !== "string") return [];
	const start = stack.indexOf(message);
	const rest = start < 0 ? stack : stack.slice(start + message.length);
	return rest
		.split("\n")
		.filter((line) => FRAME.test(line) && !line.includes("node:internal/"))
		.filter((line, i) => i < 3 || !line.includes("/node_modules/"))
		.slice(0, MAX_FRAMES)
		.map((line) =>
			line
				.trim()
				.replace("file://", "")
				.replace(/\/\S*\/node_modules\//, "")
				.replace(`${process.cwd()}/`, ""),
		);
}

/** Names that come from code or from our own tables, and never from people. */
const FACTS = {
	kind: /^[a-z_]{1,40}$/,
	code: /^[A-Z0-9_]{2,40}$/,
	sqlState: /^[A-Z0-9]{5}$/,
	table: /^\w{1,63}$/,
	column: /^\w{1,63}$/,
	constraint: /^\w{1,63}$/,
};

type Described = {
	name: string;
	stack: string[];
	cause?: Described;
} & { [fact in keyof typeof FACTS]?: string };

function describe(error: unknown, depth = 0): Described {
	if (!(error instanceof Error)) return { name: typeof error, stack: [] };
	const described: Described = {
		name: /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : "Error",
		stack: [],
	};
	for (const [fact, shape] of Object.entries(FACTS)) {
		const value = (error as unknown as Record<string, unknown>)[fact];
		if (typeof value === "string" && shape.test(value)) {
			described[fact as keyof typeof FACTS] = value;
		}
	}
	described.stack = frames(error);
	if (error.cause !== undefined && depth < 3) {
		described.cause = describe(error.cause, depth + 1);
	}
	return described;
}

function toText({ name, stack, cause, ...facts }: Described): string {
	return [
		[name, ...pairs(facts)].join(" "),
		...stack.map((line) => `    ${line}`),
		...(cause ? [`  caused by ${toText(cause)}`] : []),
	].join("\n");
}

const pairs = (values: object) =>
	Object.entries(values).map(([name, value]) => `${name}=${value}`);

const onVercel = () => !!process.env.VERCEL;

/**
 * Writes down a failure of ours, once, however many places report it. Someone's
 * broken source isn't one: that is shown with their data instead.
 */
export function report(
	event: keyof typeof EVENTS,
	error: unknown,
	more: Details = {},
): void {
	if (isObject(error)) {
		if (reported.has(error)) return;
		reported.add(error);
	}
	const details: Details = {};
	const all = { ...more, ...(isObject(error) ? known.get(error) : undefined) };
	for (const [name, value] of Object.entries(all)) {
		if (value !== undefined) details[name as keyof Details] = value;
	}
	const described = describe(error);
	console.error(
		onVercel()
			? JSON.stringify({
					event,
					...details,
					release:
						process.env.VERCEL_GIT_COMMIT_SHA ??
						process.env.VERCEL_DEPLOYMENT_ID,
					error: described,
				})
			: `${[`${EVENTS[event]}.`, ...pairs(details)].join(" ")}\n${toText(described)}`,
	);
}

/** Numbers about the hosted version. Your own server doesn't write these. */
export function count(
	event: "refreshes" | "screens",
	numbers: Record<string, number | boolean>,
): void {
	if (onVercel()) console.log(JSON.stringify({ event, ...numbers }));
}
