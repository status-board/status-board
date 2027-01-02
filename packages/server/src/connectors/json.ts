import type { JsonMapping, WidgetData } from "@status-board/schema";
import { UserError } from "../errors.ts";

/** Follows a path such as `data.items.0.count`. An empty path is the value itself. */
export function pick(value: unknown, path: string): unknown {
	let current = value;
	for (const key of path.split(".").filter(Boolean)) {
		if (
			typeof current !== "object" ||
			current === null ||
			!Object.hasOwn(current, key)
		) {
			return undefined;
		}
		current = (current as Record<string, unknown>)[key];
	}
	return current;
}

const place = (path: string) => (path ? `"${path}"` : "the reply");

function toNumber(value: unknown): number | undefined {
	if (typeof value === "string" && value.trim() === "") return undefined;
	const number =
		typeof value === "number" || typeof value === "string"
			? Number(value)
			: Number.NaN;
	return Number.isFinite(number) ? number : undefined;
}

function toText(value: unknown): string | undefined {
	return typeof value === "string"
		? value
		: typeof value === "number" || typeof value === "boolean"
			? String(value)
			: undefined;
}

function needNumber(value: unknown, path: string): number {
	const number = toNumber(value);
	if (number === undefined) {
		throw new UserError(
			value === undefined
				? `There is nothing at ${place(path)}.`
				: `We expected a number at ${place(path)}.`,
		);
	}
	return number;
}

function needRows(value: unknown, path: string): unknown[] {
	const rows = pick(value, path);
	if (!Array.isArray(rows)) {
		throw new UserError(
			rows === undefined
				? `There is nothing at ${place(path)}.`
				: `We expected a list at ${place(path)}.`,
		);
	}
	return rows.slice(0, 1000);
}

function needText(row: unknown, path: string, index: number): string {
	const text = toText(pick(row, path));
	if (text === undefined) {
		throw new UserError(`Row ${index + 1} has no text at ${place(path)}.`);
	}
	return text;
}

type State = Extract<WidgetData, { kind: "status" }>["items"][number]["state"];

const WORDS: Record<State, string[]> = {
	ok: ["ok", "up", "operational", "healthy", "passing", "passed", "success"],
	warning: ["warning", "warn", "degraded", "partial", "slow", "maintenance"],
	down: ["down", "error", "failed", "failing", "failure", "critical", "outage"],
	unknown: [],
};

/** Services use many words for the same few states. */
export function toState(value: unknown): State {
	if (value === true) return "ok";
	if (value === false) return "down";
	const words = String(value)
		.toLowerCase()
		.split(/[^a-z]+/);
	// "Not ok" could mean anything from late to broken.
	if (words.includes("not")) return "unknown";
	for (const state of ["down", "warning", "ok"] as const) {
		if (WORDS[state].some((w) => words.includes(w))) return state;
	}
	return "unknown";
}

export function readJson(reply: unknown, mapping: JsonMapping): WidgetData {
	switch (mapping.kind) {
		case "number": {
			const previous = mapping.previous
				? toNumber(pick(reply, mapping.previous))
				: undefined;
			return {
				kind: "number",
				value: needNumber(pick(reply, mapping.value), mapping.value),
				...(previous !== undefined && { previous }),
				...(mapping.unit && { unit: mapping.unit }),
			};
		}
		case "series": {
			const rows = needRows(reply, mapping.rows);
			return {
				kind: "series",
				series: mapping.lines.map(({ name, y }) => {
					const points = rows.map((row, i) => ({
						x: needText(row, mapping.x, i),
						y: toNumber(pick(row, y)) ?? null,
					}));
					// A few gaps are normal. Nothing but gaps is a wrong path.
					if (points.length > 0 && points.every((p) => p.y === null)) {
						throw new UserError(`No row has a number at ${place(y)}.`);
					}
					return { name, points };
				}),
			};
		}
		case "table":
			return {
				kind: "table",
				columns: mapping.columns.map((c) => c.name),
				rows: needRows(reply, mapping.rows).map((row) =>
					mapping.columns.map(({ value }) => {
						const cell = pick(row, value);
						return typeof cell === "number" && Number.isFinite(cell)
							? cell
							: (toText(cell) ?? null);
					}),
				),
			};
		case "status":
			return {
				kind: "status",
				items: needRows(reply, mapping.rows).map((row, i) => {
					const detail = mapping.detail && toText(pick(row, mapping.detail));
					return {
						name: needText(row, mapping.name, i),
						state: toState(pick(row, mapping.state)),
						...(detail && { detail }),
					};
				}),
			};
	}
}
