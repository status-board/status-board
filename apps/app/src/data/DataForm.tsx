"use client";

import {
	type DataKind,
	isFetched,
	type JsonMapping,
	REFRESH_SECONDS,
	type Secrets,
	type Source,
	type SourceType,
	type WidgetData,
	type WidgetType,
	widget as widgetFormat,
} from "@status-board/schema";
import type { Limits } from "@status-board/server";
import { WidgetPreview } from "@status-board/widgets";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import {
	createPushToken,
	deleteDataset,
	lookAtReply,
	saveDataset,
	tryDataset,
} from "@/app/actions";
import { Button, Field, Problem } from "@/components/ui";
import { useWidth } from "@/components/useWidth";
import { KINDS } from "@/editor/names";
import { EXAMPLE, fromText, isTyped, toText } from "./csv";
import { JsonFields } from "./JsonFields";
import { refreshName, SOURCES, SOURCES_FOR } from "./names";
import { emptyRow, SecretFields, type SecretRow } from "./SecretFields";

export type Existing = {
	id: string;
	name: string;
	source: Source;
	kind: DataKind;
	refreshSeconds: number;
	secretNames: string[];
	hasPushToken: boolean;
	value: WidgetData | undefined;
	error: string | undefined;
};

type Props = {
	existing?: Existing;
	kind?: DataKind;
	/** The widget that is waiting for this data. */
	back?: { board: string; widget: string } | null;
	/** Where this server is reached, for the example command. */
	origin: string;
	limits: Limits | null;
};

const MAPPING: Record<Exclude<DataKind, "events">, JsonMapping> = {
	number: { kind: "number", value: "" },
	series: { kind: "series", rows: "", x: "", lines: [{ name: "", y: "" }] },
	table: { kind: "table", rows: "", columns: [{ name: "", value: "" }] },
	status: { kind: "status", rows: "", name: "", state: "" },
};

function blankSource(type: SourceType, kind: DataKind): Source {
	switch (type) {
		case "json":
			return {
				type,
				url: "",
				mapping: MAPPING[kind === "events" ? "number" : kind],
			};
		case "uptime":
			return { type, sites: [{ name: "", url: "" }] };
		case "calendar":
			return { type, url: "", days: 14 };
		case "github":
			return {
				type,
				repo: "",
				show: kind === "status" ? "checks" : "pull-requests",
			};
		case "push":
			return { type, kind };
		case "fixed":
			return {
				type,
				data: fromText(
					isTyped(kind) ? kind : "number",
					EXAMPLE[isTyped(kind) ? kind : "number"],
				),
			};
	}
}

const DRAWN_AS: Record<DataKind, WidgetType> = {
	number: "number",
	series: "chart",
	table: "table",
	status: "status",
	events: "calendar",
};

/** How the data looks in a widget of a common size. */
function Sample({
	kind,
	name,
	value,
}: {
	kind: DataKind;
	name: string;
	value: WidgetData | undefined;
}) {
	const [ref, width] = useWidth();
	const u = width / 900;
	const widget = useMemo(
		() =>
			widgetFormat.parse({
				id: "sample",
				type: DRAWN_AS[kind],
				title: name || undefined,
				datasetId: "sample",
				position: { x: 0, y: 0, w: 1, h: 1 },
			}),
		[kind, name],
	);
	return (
		<div ref={ref} className="aspect-[900/520]">
			{width > 0 && (
				<WidgetPreview
					widget={widget}
					data={value}
					width={width}
					height={520 * u}
					u={u}
				/>
			)}
		</div>
	);
}

const TEXT_HELP: Record<string, string> = {
	number: "You can add the earlier value and a unit: 42, 38, %",
	series:
		"The first row has the names, the first column the labels. You can paste from a spreadsheet",
	table: "The first row has the column names. You can paste from a spreadsheet",
	status: "One per line: a name, then ok, warning, down or unknown",
};

export function DataForm({ existing, back, origin, limits, ...props }: Props) {
	const router = useRouter();
	const [kind, setKind] = useState<DataKind>(
		existing?.kind ?? props.kind ?? "number",
	);
	const [name, setName] = useState(existing?.name ?? "");
	const [source, setSource] = useState<Source>(
		() => existing?.source ?? blankSource(SOURCES_FOR[kind][0], kind),
	);
	const [text, setText] = useState(() =>
		source.type === "fixed" ? toText(source.data) : "",
	);
	const [textProblem, setTextProblem] = useState("");
	const [secrets, setSecrets] = useState<SecretRow[] | null>(
		existing?.secretNames.length ? null : [],
	);
	const [refreshSeconds, setRefresh] = useState(
		existing?.refreshSeconds ?? 300,
	);
	const [value, setValue] = useState(existing?.value);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [problem, setProblem] = useState(existing?.error ?? "");
	const [busy, setBusy] = useState<"try" | "save" | null>(null);
	const [token, setToken] = useState("");

	function choose(type: SourceType, forKind = kind) {
		const next = blankSource(type, forKind);
		setSource(next);
		setErrors({});
		setProblem("");
		setTextProblem("");
		setValue(next.type === "fixed" ? next.data : undefined);
		setText(next.type === "fixed" ? toText(next.data) : "");
		setSecrets([]);
	}

	function chooseKind(next: DataKind) {
		setKind(next);
		const allowed: readonly SourceType[] = SOURCES_FOR[next];
		choose(
			allowed.includes(source.type) ? source.type : SOURCES_FOR[next][0],
			next,
		);
	}

	function type(next: string) {
		setText(next);
		if (!isTyped(kind)) return;
		try {
			const data = fromText(kind, next);
			setSource({ type: "fixed", data });
			setValue(data);
			setTextProblem("");
		} catch (error) {
			setTextProblem(error instanceof Error ? error.message : "Check the text");
		}
	}

	const secretValues = (): Secrets | undefined =>
		secrets === null
			? undefined
			: Object.fromEntries(
					secrets
						.filter((r) => r.name || r.value)
						.map((r) => [r.name.trim(), r.value]),
				);

	const input = () => ({ source, secrets: secretValues() });
	const savedId = existing?.id ?? null;

	/** Runs something on the server and shows what went wrong, if anything. */
	async function attempt<T>(
		what: "try" | "save",
		work: () => Promise<
			| { ok: true; value: T }
			| { ok: false; message: string; fields?: Record<string, string> }
		>,
	): Promise<{ value: T } | null> {
		setBusy(what);
		setErrors({});
		setProblem("");
		try {
			const result = await work();
			if (result.ok) return { value: result.value };
			setErrors(result.fields ?? {});
			const other = Object.entries(result.fields ?? {}).find(([path]) =>
				path.startsWith("secrets"),
			);
			setProblem(other?.[1] ?? result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		} finally {
			setBusy(null);
		}
		return null;
	}

	async function tryOut() {
		const result = await attempt("try", () => tryDataset(savedId, input()));
		if (result) setValue(result.value);
	}

	async function save(event: FormEvent) {
		event.preventDefault();
		if (textProblem) return;
		const result = await attempt("save", () =>
			saveDataset(savedId, { name, refreshSeconds, ...input() }),
		);
		if (!result) return;
		if (source.type === "push" && !existing?.hasPushToken) {
			// Stays here, because this is the only time the token can be shown.
			router.replace(
				`/data/${result.value}?new=1${back ? `&board=${back.board}&widget=${back.widget}` : ""}`,
			);
			return;
		}
		router.push(
			back
				? `/dashboards/${back.board}?widget=${encodeURIComponent(back.widget)}&dataset=${result.value}`
				: "/data",
		);
		router.refresh();
	}

	async function makeToken() {
		if (!existing) return;
		const result = await attempt("save", () => createPushToken(existing.id));
		if (result) setToken(result.value);
	}

	async function remove() {
		if (!existing || !confirm(`Delete "${existing.name}"?`)) return;
		const result = await attempt("save", () => deleteDataset(existing.id));
		if (result) router.push("/data");
	}

	const fetched = isFetched(source.type);
	return (
		<form
			onSubmit={save}
			noValidate
			className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
		>
			<div className="flex flex-col gap-6">
				<Field label="Name" error={errors.name}>
					<input
						className="field"
						value={name}
						maxLength={80}
						placeholder="Open orders"
						aria-invalid={!!errors.name}
						onChange={(e) => setName(e.target.value)}
					/>
				</Field>

				{/* Widgets that use this data expect it to stay the same kind. */}
				{!existing && !back && (
					<Field label="What it is">
						<select
							className="field"
							value={kind}
							onChange={(e) => chooseKind(e.target.value as DataKind)}
						>
							{(Object.keys(KINDS) as DataKind[]).map((k) => (
								<option key={k} value={k}>
									{KINDS[k]}
								</option>
							))}
						</select>
					</Field>
				)}

				<fieldset>
					<legend className="mb-2 font-semibold text-[0.9375rem]">
						Where it comes from
					</legend>
					<div className="flex flex-col gap-2">
						{SOURCES_FOR[kind].map((option) => (
							<label key={option} className="flex items-baseline gap-3">
								<input
									type="radio"
									name="source"
									checked={source.type === option}
									onChange={() => choose(option)}
								/>
								<span>
									{SOURCES[option].name}
									<span className="block text-muted text-sm">
										{SOURCES[option].about}
									</span>
								</span>
							</label>
						))}
					</div>
				</fieldset>

				{source.type === "json" && (
					<JsonFields
						key={kind}
						source={source}
						errors={errors}
						onChange={setSource}
						look={() =>
							lookAtReply(savedId, {
								url: source.url,
								secrets: secretValues(),
							})
						}
					/>
				)}
				{source.type === "fixed" && (
					<Field
						label="Data"
						hint={TEXT_HELP[kind]}
						error={textProblem || undefined}
					>
						<textarea
							className="field min-h-40"
							value={text}
							spellCheck={false}
							aria-invalid={!!textProblem}
							onChange={(e) => type(e.target.value)}
						/>
					</Field>
				)}
				{source.type === "uptime" && (
					<Sites source={source} errors={errors} onChange={setSource} />
				)}
				{source.type === "calendar" && (
					<>
						<Field
							label="Address"
							hint="In Google Calendar: Settings, your calendar, Secret address in iCal format"
							error={errors["source.url"]}
						>
							<input
								type="url"
								className="field"
								placeholder="https://"
								value={source.url}
								aria-invalid={!!errors["source.url"]}
								onChange={(e) => setSource({ ...source, url: e.target.value })}
							/>
						</Field>
						<Field label="How far ahead">
							<select
								className="field"
								value={source.days}
								onChange={(e) =>
									setSource({ ...source, days: Number(e.target.value) })
								}
							>
								{[1, 7, 14, 30, 60].map((d) => (
									<option key={d} value={d}>
										{d === 1 ? "1 day" : `${d} days`}
									</option>
								))}
							</select>
						</Field>
					</>
				)}
				{source.type === "github" && (
					<>
						<Field label="Repository" error={errors["source.repo"]}>
							<input
								className="field"
								placeholder="owner/repository"
								value={source.repo}
								aria-invalid={!!errors["source.repo"]}
								onChange={(e) => setSource({ ...source, repo: e.target.value })}
							/>
						</Field>
						{kind === "number" && (
							<Field label="Count">
								<select
									className="field"
									value={source.show}
									onChange={(e) =>
										setSource({
											...source,
											show: e.target.value as typeof source.show,
										})
									}
								>
									<option value="pull-requests">Open pull requests</option>
									<option value="issues">Open issues</option>
								</select>
							</Field>
						)}
						<Field
							label="Token"
							hint={
								secrets === null
									? "A token is saved. Type a new one to replace it"
									: "Needed for private repositories, and for refreshing often"
							}
						>
							<input
								type="password"
								className="field"
								autoComplete="off"
								value={secrets?.[0]?.value ?? ""}
								onChange={(e) =>
									setSecrets(
										e.target.value
											? [
													{
														...emptyRow(),
														name: "token",
														value: e.target.value,
													},
												]
											: existing?.secretNames.length
												? null
												: [],
									)
								}
							/>
						</Field>
					</>
				)}
				{source.type === "push" && (
					<Push
						existing={existing}
						kind={source.kind}
						token={token}
						origin={origin}
						perMinute={limits?.pushesPerMinute}
						onMakeToken={makeToken}
					/>
				)}

				{(source.type === "json" || source.type === "calendar") && (
					<SecretFields
						rows={secrets}
						savedNames={existing?.secretNames ?? []}
						onChange={setSecrets}
					/>
				)}

				{fetched && (
					<Field label="Refresh">
						<select
							className="field"
							value={refreshSeconds}
							onChange={(e) => setRefresh(Number(e.target.value))}
						>
							{REFRESH_SECONDS.filter(
								(s) =>
									s >= (limits?.refreshSeconds ?? 0) ||
									s === existing?.refreshSeconds,
							).map((s) => (
								<option key={s} value={s}>
									{refreshName(s)}
								</option>
							))}
						</select>
					</Field>
				)}
			</div>

			<div className="lg:sticky lg:top-8 lg:self-start">
				<Sample kind={kind} name={name} value={value} />
				<div className="mt-6 flex flex-wrap items-center gap-3">
					<Button type="submit" kind="primary" disabled={busy !== null}>
						{busy === "save" ? "Saving" : "Save"}
					</Button>
					{fetched && (
						<Button onClick={tryOut} disabled={busy !== null}>
							{busy === "try" ? "Trying" : "Try it"}
						</Button>
					)}
					<Link
						href={back ? `/dashboards/${back.board}` : "/data"}
						className="px-3 text-brand hover:underline"
					>
						Cancel
					</Link>
					{existing && (
						<Button kind="danger" className="ml-auto px-0!" onClick={remove}>
							Delete
						</Button>
					)}
				</div>
				<div className="mt-3">
					<Problem>{problem}</Problem>
				</div>
			</div>
		</form>
	);
}

type UptimeSource = Extract<Source, { type: "uptime" }>;

function Sites({
	source,
	errors,
	onChange,
}: {
	source: UptimeSource;
	errors: Record<string, string>;
	onChange: (source: UptimeSource) => void;
}) {
	const { sites } = source;
	const edit = (index: number, part: Partial<(typeof sites)[number]>) =>
		onChange({
			...source,
			sites: sites.map((s, i) => (i === index ? { ...s, ...part } : s)),
		});
	return (
		<fieldset className="flex flex-col gap-3">
			<legend className="mb-1 font-semibold text-[0.9375rem]">Sites</legend>
			{sites.map((site, i) => {
				const error =
					errors[`source.sites.${i}.url`] ??
					(errors[`source.sites.${i}.name`] && "Give the site a name");
				return (
					// biome-ignore lint/suspicious/noArrayIndexKey: a site is its position in the list.
					<div key={i}>
						<div className="flex items-center gap-2">
							<input
								className="field max-w-40"
								aria-label={`Name of site ${i + 1}`}
								placeholder="Website"
								value={site.name}
								onChange={(e) => edit(i, { name: e.target.value })}
							/>
							<input
								className="field"
								type="url"
								aria-label={`Address of site ${i + 1}`}
								placeholder="https://"
								value={site.url}
								aria-invalid={!!error}
								onChange={(e) => edit(i, { url: e.target.value })}
							/>
							{sites.length > 1 && (
								<Button
									kind="quiet"
									className="px-1!"
									onClick={() =>
										onChange({ ...source, sites: sites.toSpliced(i, 1) })
									}
								>
									Remove
								</Button>
							)}
						</div>
						{error && <p className="mt-1 text-alert text-sm">{error}</p>}
					</div>
				);
			})}
			{sites.length < 20 && (
				<Button
					kind="quiet"
					className="self-start px-0!"
					onClick={() =>
						onChange({ ...source, sites: [...sites, { name: "", url: "" }] })
					}
				>
					Add a site
				</Button>
			)}
		</fieldset>
	);
}

const BODY: Record<DataKind, unknown> = {
	number: { value: 42, previous: 38 },
	series: {
		series: [
			{
				name: "Orders",
				points: [
					{ x: "Mon", y: 12 },
					{ x: "Tue", y: 18 },
				],
			},
		],
	},
	table: {
		columns: ["Name", "Deals"],
		rows: [
			["Ada", 7],
			["Grace", 5],
		],
	},
	status: { items: [{ name: "Website", state: "ok" }] },
	events: { events: [{ title: "Launch", start: "2027-03-01T09:00:00Z" }] },
};

function Push({
	existing,
	kind,
	token,
	origin,
	perMinute,
	onMakeToken,
}: {
	existing: Existing | undefined;
	kind: DataKind;
	token: string;
	origin: string;
	/** How often a team can send data, if there is a limit. */
	perMinute: number | undefined;
	onMakeToken: () => void;
}) {
	if (!existing) {
		return (
			<p className="text-muted leading-relaxed">
				Save first. Then you get a token for your script.
			</p>
		);
	}
	const command = `curl ${origin}/api/push \\
  -H "Authorization: Bearer ${token || "YOUR_TOKEN"}" \\
  -d '${JSON.stringify(BODY[kind])}'`;
	return (
		<div className="flex flex-col items-start gap-3">
			{token ? (
				<p className="leading-relaxed">
					Copy the command now. The token can't be shown again.
				</p>
			) : (
				<>
					<p className="text-muted leading-relaxed">
						{existing.hasPushToken
							? "A new token replaces the one in use, which then stops working."
							: "Make a token, then send the data like this."}
					</p>
					<Button onClick={onMakeToken}>
						{existing.hasPushToken ? "Replace the token" : "Make a token"}
					</Button>
				</>
			)}
			<pre className="w-full overflow-x-auto rounded border border-line bg-field p-3 text-sm">
				{command}
			</pre>
			{perMinute && (
				<p className="text-muted text-sm">
					{`The free beta takes data up to ${perMinute} times a minute per team.`}
				</p>
			)}
			{/* Browsers only let a page copy over HTTPS. */}
			{token && window.isSecureContext && (
				<Button onClick={() => navigator.clipboard.writeText(command)}>
					Copy
				</Button>
			)}
		</div>
	);
}
