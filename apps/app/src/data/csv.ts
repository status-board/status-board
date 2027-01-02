import type { DataKind, WidgetData } from "@status-board/schema";

/** Reads rows copied from a spreadsheet (tabs) or a CSV file (commas). */
export function parseRows(text: string): string[][] {
	const separator = text.includes("\t") ? "\t" : ",";
	const rows: string[][] = [[]];
	let cell = "";
	let quoted = false;
	const endCell = () => {
		rows.at(-1)?.push(cell.trim());
		cell = "";
	};
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c !== '"') cell += c;
			else if (text[i + 1] === '"') {
				cell += c;
				i++;
			} else quoted = false;
		} else if (c === '"' && cell.trim() === "") {
			cell = "";
			quoted = true;
		} else if (c === separator) endCell();
		else if (c === "\n") {
			endCell();
			rows.push([]);
		} else if (c !== "\r") cell += c;
	}
	endCell();
	return rows.filter((row) => row.some((c) => c !== ""));
}

const writeCell = (value: string | number | null) => {
	const text = value === null ? "" : String(value);
	return /[",\n\t]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const writeRows = (rows: (string | number | null)[][]) =>
	rows.map((row) => row.map(writeCell).join(", ")).join("\n");

/** An empty cell is missing, not zero. */
function toNumber(cell: string | undefined): number | null {
	if (!cell) return null;
	const number = Number(cell);
	if (!Number.isFinite(number)) throw new Error(`"${cell}" isn't a number`);
	return number;
}

const STATES = ["ok", "warning", "down", "unknown"] as const;

/** The kinds of data that people can type in by hand. */
export const TYPED_KINDS = ["number", "series", "table", "status"] as const;
export type TypedKind = (typeof TYPED_KINDS)[number];

export const EXAMPLE: Record<TypedKind, string> = {
	number: "42",
	series: "Day, Orders\nMon, 12\nTue, 18\nWed, 15",
	table: "Name, Deals\nAda, 7\nGrace, 5",
	status: "Website, ok\nPayments, warning, Slow\nEmail, down",
};

/** Turns typed or pasted text into data. Throws an error that says what's wrong. */
export function fromText(kind: TypedKind, text: string): WidgetData {
	if (kind === "number") {
		const [cell, previous, unit] = parseRows(text)[0] ?? [];
		const value = toNumber(cell);
		if (value === null) throw new Error("Enter a number");
		const before = toNumber(previous);
		return {
			kind,
			value,
			...(before !== null && { previous: before }),
			...(unit && { unit }),
		};
	}
	const [header = [], ...rows] = parseRows(text);
	if (kind === "series") {
		if (header.length < 2) {
			throw new Error("Put the labels in the first column and a name on top");
		}
		return {
			kind,
			series: header.slice(1).map((name, i) => ({
				name,
				points: rows.map((row) => ({
					x: row[0] ?? "",
					y: toNumber(row[i + 1]),
				})),
			})),
		};
	}
	if (kind === "table") {
		if (header.length === 0) throw new Error("Start with the column names");
		return {
			kind,
			columns: header,
			rows: rows.map((row) =>
				header.map((_, i) => {
					const cell = row[i];
					if (!cell) return null;
					const number = Number(cell);
					// Keeps codes such as 007 as they were typed.
					return String(number) === cell ? number : cell;
				}),
			),
		};
	}
	return {
		kind: "status",
		items: [header, ...rows]
			.filter((row) => row.length > 0)
			.map(([name = "", word = "", detail]) => {
				const state = STATES.find((s) => s === word.toLowerCase());
				if (!state) {
					throw new Error(
						`After "${name}", write ok, warning, down or unknown`,
					);
				}
				return { name, state, ...(detail && { detail }) };
			}),
	};
}

export const isTyped = (kind: DataKind): kind is TypedKind =>
	(TYPED_KINDS as readonly string[]).includes(kind);

export function toText(data: WidgetData): string {
	switch (data.kind) {
		case "number":
			return writeRows([
				[
					data.value,
					...(data.previous !== undefined || data.unit
						? [data.previous ?? null]
						: []),
					...(data.unit ? [data.unit] : []),
				],
			]);
		case "series":
			return writeRows([
				["", ...data.series.map((s) => s.name)],
				...(data.series[0]?.points ?? []).map(({ x }, i) => [
					x,
					...data.series.map((s) => s.points[i]?.y ?? null),
				]),
			]);
		case "table":
			return writeRows([data.columns, ...data.rows]);
		case "status":
			return writeRows(
				data.items.map((i) => [
					i.name,
					i.state,
					...(i.detail ? [i.detail] : []),
				]),
			);
		case "events":
			return "";
	}
}
