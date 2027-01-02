import type { JsonMapping, Source } from "@status-board/schema";
import { useState } from "react";
import { Button, Field, Problem } from "@/components/ui";
import { JsonTree } from "./JsonTree";
import { pathFor, type Wanted } from "./paths";

type JsonSource = Extract<Source, { type: "json" }>;

type Props = {
	source: JsonSource;
	errors: Record<string, string>;
	onChange: (source: JsonSource) => void;
	/** Gets the reply of the address as it is filled in now. */
	look: () => Promise<
		{ ok: true; value: unknown } | { ok: false; message: string }
	>;
};

/** One text field for a path, and how to change it. */
type PathField = {
	key: string;
	label: string;
	wanted: Wanted;
	value: string;
	set: (path: string) => JsonMapping;
	optional?: boolean;
};

const replaceAt = <T,>(list: T[], index: number, part: Partial<T>): T[] =>
	list.map((item, i) => (i === index ? { ...item, ...part } : item));

const titleOf = (path: string) => {
	const last = path.split(".").at(-1)?.replaceAll(/[_-]/g, " ").trim() ?? "";
	return last.charAt(0).toUpperCase() + last.slice(1);
};

function fieldsOf(m: JsonMapping): PathField[] {
	const rows = (label: string): PathField => ({
		key: "rows",
		label,
		wanted: "rows",
		value: "rows" in m ? m.rows : "",
		set: (rows) => ({ ...m, rows }) as JsonMapping,
		optional: true,
	});
	const field = (
		key: string,
		label: string,
		wanted: Wanted,
		optional = false,
	): PathField => ({
		key,
		label,
		wanted,
		optional,
		value: (m as Record<string, unknown>)[key]?.toString() ?? "",
		set: (path) => ({ ...m, [key]: path }) as JsonMapping,
	});
	switch (m.kind) {
		case "number":
			return [
				field("value", "The number", "value", true),
				field("previous", "Compare with", "value", true),
			];
		case "series":
			return [
				rows("The list"),
				field("x", "Label of each point", "inRow"),
				...m.lines.map(
					({ name, y }, i): PathField => ({
						key: `lines.${i}.y`,
						label: m.lines.length > 1 ? `Value of line ${i + 1}` : "Value",
						wanted: "inRow",
						value: y,
						set: (path) => ({
							...m,
							lines: replaceAt(m.lines, i, {
								y: path,
								name: name && name !== titleOf(y) ? name : titleOf(path),
							}),
						}),
					}),
				),
			];
		case "table":
			return [
				rows("The list"),
				...m.columns.map(
					({ name, value }, i): PathField => ({
						key: `columns.${i}.value`,
						label: `Column ${i + 1}`,
						wanted: "inRow",
						value,
						set: (path) => ({
							...m,
							columns: replaceAt(m.columns, i, {
								value: path,
								name: name && name !== titleOf(value) ? name : titleOf(path),
							}),
						}),
					}),
				),
			];
		case "status":
			return [
				rows("The list"),
				field("name", "Name", "inRow"),
				field("state", "State", "inRow"),
				field("detail", "Detail", "inRow", true),
			];
	}
}

const HELP: Record<Wanted, string> = {
	value: "Click the value in the reply",
	rows: "Click anything inside the list. Empty means the whole reply is the list",
	inRow: "Click it in any row of the list",
};

export function JsonFields({ source, errors, onChange, look }: Props) {
	const { mapping } = source;
	const fields = fieldsOf(mapping);
	const [active, setActive] = useState(fields[0]?.key ?? "");
	const [reply, setReply] = useState<{ value: unknown }>();
	const [problem, setProblem] = useState("");
	const [busy, setBusy] = useState(false);
	const setMapping = (mapping: JsonMapping) => onChange({ ...source, mapping });

	async function load() {
		setBusy(true);
		setProblem("");
		try {
			const result = await look();
			if (result.ok) setReply({ value: result.value });
			else setProblem(result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		}
		setBusy(false);
	}

	function pick(clicked: string[]) {
		const index = fields.findIndex((f) => f.key === active);
		const field = fields[index];
		if (!field || !reply) return;
		const rows = "rows" in mapping ? mapping.rows : "";
		const path = pathFor(reply.value, clicked, field.wanted, rows);
		if (path === null) {
			setProblem(
				field.wanted === "rows"
					? "That isn't inside a list."
					: "Pick something inside the list you chose.",
			);
			return;
		}
		setProblem("");
		setMapping(field.set(path));
		// On to the next one that is still empty.
		const next = fields.slice(index + 1).find((f) => !f.value && !f.optional);
		if (next) setActive(next.key);
	}

	const names =
		mapping.kind === "series"
			? mapping.lines
			: mapping.kind === "table"
				? mapping.columns
				: [];
	const noun = mapping.kind === "series" ? "line" : "column";

	return (
		<div className="flex flex-col gap-5">
			<div>
				<Field label="Address" error={errors["source.url"]}>
					<input
						type="url"
						className="field"
						placeholder="https://api.example.com/orders"
						value={source.url}
						aria-invalid={!!errors["source.url"]}
						onChange={(e) => onChange({ ...source, url: e.target.value })}
					/>
				</Field>
				<Button
					className="mt-3"
					onClick={load}
					disabled={busy || source.url === ""}
				>
					{busy ? "Loading" : reply ? "Load again" : "Load the reply"}
				</Button>
			</div>

			{reply && (
				<div className="max-h-80 overflow-auto rounded border border-line bg-field p-3 text-[0.9375rem]">
					<JsonTree value={reply.value} onPick={pick} />
				</div>
			)}
			<Problem>{problem}</Problem>

			{fields.map((f) => {
				const error = errors[`source.mapping.${f.key}`];
				return (
					<Field
						key={f.key}
						label={
							f.optional && f.wanted !== "rows" && f.key !== "value"
								? `${f.label} (optional)`
								: f.label
						}
						error={error}
						hint={reply && active === f.key ? HELP[f.wanted] : undefined}
					>
						<input
							className={`field ${reply && active === f.key ? "border-brand! ring-1 ring-brand" : ""}`}
							spellCheck={false}
							autoCapitalize="off"
							value={f.value}
							aria-invalid={!!error}
							onFocus={() => setActive(f.key)}
							onChange={(e) => setMapping(f.set(e.target.value))}
						/>
					</Field>
				);
			})}

			{mapping.kind === "number" && (
				<Field label="Unit (optional)" hint="Shown right after the number">
					<input
						className="field"
						maxLength={12}
						placeholder=" ms"
						value={mapping.unit ?? ""}
						onChange={(e) =>
							setMapping({ ...mapping, unit: e.target.value || undefined })
						}
					/>
				</Field>
			)}

			{names.map(({ name }, i) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: a line or column is its position.
					key={i}
					className="flex items-end gap-2"
				>
					<div className="flex-1">
						<Field
							label={`Name of ${noun} ${i + 1}`}
							error={
								errors[
									`source.mapping.${noun === "line" ? "lines" : "columns"}.${i}.name`
								] && "Give it a name"
							}
						>
							<input
								className="field"
								value={name}
								onChange={(e) =>
									setMapping(
										mapping.kind === "series"
											? {
													...mapping,
													lines: replaceAt(mapping.lines, i, {
														name: e.target.value,
													}),
												}
											: mapping.kind === "table"
												? {
														...mapping,
														columns: replaceAt(mapping.columns, i, {
															name: e.target.value,
														}),
													}
												: mapping,
									)
								}
							/>
						</Field>
					</div>
					{names.length > 1 && (
						<Button
							kind="quiet"
							className="px-1!"
							onClick={() =>
								setMapping(
									mapping.kind === "series"
										? { ...mapping, lines: mapping.lines.toSpliced(i, 1) }
										: mapping.kind === "table"
											? { ...mapping, columns: mapping.columns.toSpliced(i, 1) }
											: mapping,
								)
							}
						>
							Remove
						</Button>
					)}
				</div>
			))}
			{((mapping.kind === "series" && mapping.lines.length < 3) ||
				(mapping.kind === "table" && mapping.columns.length < 8)) && (
				<Button
					kind="quiet"
					className="self-start px-0!"
					onClick={() => {
						if (mapping.kind === "series") {
							setActive(`lines.${mapping.lines.length}.y`);
							setMapping({
								...mapping,
								lines: [...mapping.lines, { name: "", y: "" }],
							});
						} else if (mapping.kind === "table") {
							setActive(`columns.${mapping.columns.length}.value`);
							setMapping({
								...mapping,
								columns: [...mapping.columns, { name: "", value: "" }],
							});
						}
					}}
				>
					{`Add a ${noun}`}
				</Button>
			)}
		</div>
	);
}
