"use client";

import {
	type Dashboard,
	datasetOf,
	publishProblems,
	type Widget,
	type WidgetType,
} from "@status-board/schema";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deleteDashboard, publishDashboard } from "@/app/actions";
import { TvPreview } from "@/components/TvPreview";
import { Button, Problem } from "@/components/ui";
import { BoardSettings } from "./BoardSettings";
import { Canvas } from "./Canvas";
import { addWidget, changeWidget, removeWidget } from "./edit";
import { begin, change, redo, undo } from "./history";
import { WIDGET_TYPES, WIDGETS } from "./names";
import { type SaveState, useAutosave } from "./useAutosave";
import { useValues } from "./useValues";
import { type DatasetChoice, WidgetSettings } from "./WidgetSettings";

type Props = {
	id: string;
	revision: number;
	draft: Dashboard;
	/** Whether the screens already show this draft. */
	published: boolean;
	datasets: DatasetChoice[];
	/** Data that was just made for a widget. */
	connect: { widget: string; dataset: string } | null;
};

/**
 * How wide a 55-inch TV looks from a few meters away, on a monitor at arm's
 * length. Text that can't be read at this size can't be read on the wall.
 */
const TV_WIDTH = 1.21;
const ARM = 0.6;
const PIXELS_PER_METER = 96 / 0.0254;
const seenFrom = (meters: number) =>
	Math.round(((TV_WIDTH * ARM) / meters) * PIXELS_PER_METER);

/** Meters away, or 0 for as large as fits. */
const VIEWS = [
	[0, "Close up"],
	[3, "From 3 m"],
	[6, "From 6 m"],
] as const;

export function Editor(props: Props) {
	const { id, datasets, connect } = props;
	const [history, setHistory] = useState(() => begin(props.draft));
	const [selected, setSelected] = useState<string | null>(null);
	const [live, setLive] = useState(props.published ? props.draft : null);
	const [publishing, setPublishing] = useState(false);
	const [notice, setNotice] = useState("");
	const [problem, setProblem] = useState("");
	const [view, setView] = useState(0);
	const board = history.now;
	const { status, flush } = useAutosave(id, props.revision, board);

	const update = useCallback((next: Dashboard, group?: string) => {
		setHistory((h) => change(h, next, group));
		setNotice("");
		setProblem("");
	}, []);

	useEffect(() => {
		if (!connect) return;
		setSelected(connect.widget);
		setHistory((h) =>
			change(
				h,
				changeWidget(h.now, connect.widget, {
					datasetId: connect.dataset,
				} as Partial<Widget>),
			),
		);
		// Otherwise a reload would connect it again after a change of mind.
		window.history.replaceState(null, "", location.pathname);
	}, [connect]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
			// Text fields have an undo of their own.
			if ((event.target as HTMLElement).closest("input, textarea")) return;
			const key = event.key.toLowerCase();
			if (key !== "z" && key !== "y") return;
			event.preventDefault();
			setHistory(key === "y" || event.shiftKey ? redo : undo);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const ids = useMemo(
		() => [
			...new Set(board.widgets.map(datasetOf).filter((d): d is string => !!d)),
		],
		[board.widgets],
	);
	const { data, stale } = useValues(ids);

	const problems = publishProblems(board);
	const unfinished = new Set(problems.map((p) => p.widgetId));
	const widget = board.widgets.find((w) => w.id === selected);

	function add(type: WidgetType) {
		const added = addWidget(board, type);
		if (!added) {
			setProblem(
				"There's no room left. Make a widget smaller, or add rows or columns.",
			);
			return;
		}
		update(added);
		setSelected(added.widgets.at(-1)?.id ?? null);
	}

	function remove(widgetId: string) {
		update(removeWidget(board, widgetId));
		setSelected(null);
		setNotice("Widget removed. Undo brings it back.");
	}

	async function publish() {
		const [first] = problems;
		if (first) {
			setSelected(first.widgetId);
			setProblem(
				problems.length === 1
					? "One widget isn't finished yet."
					: `${problems.length} widgets aren't finished yet.`,
			);
			return;
		}
		setPublishing(true);
		setProblem("");
		const sent = board;
		try {
			const revision = await flush();
			if (revision !== null) {
				const result = await publishDashboard(id, revision);
				if (result.ok) {
					setLive(sent);
					setNotice("Published. Screens change within a few seconds.");
				} else setProblem(result.message);
			}
		} catch {
			setProblem("Couldn't publish. Check your connection and try again.");
		}
		setPublishing(false);
	}

	const current = live === board;
	return (
		<div className="flex min-h-dvh flex-col lg:h-dvh">
			<header className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
				<Link href="/" className="text-brand hover:underline">
					All dashboards
				</Link>
				<h1 className="max-w-xs truncate font-semibold text-lg">
					{board.name}
				</h1>
				<Saved status={status} onRetry={flush} />
				<div className="ml-auto flex items-center gap-2">
					<Button
						kind="quiet"
						className="px-2!"
						disabled={history.past.length === 0}
						onClick={() => setHistory(undo)}
					>
						Undo
					</Button>
					<Button
						kind="quiet"
						className="px-2!"
						disabled={history.future.length === 0}
						onClick={() => setHistory(redo)}
					>
						Redo
					</Button>
					<Button
						kind="primary"
						className="ml-2"
						disabled={current || publishing || status.state === "conflict"}
						onClick={publish}
					>
						{publishing ? "Publishing" : current ? "Published" : "Publish"}
					</Button>
				</div>
			</header>

			<div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
				<main className="@container flex min-w-0 flex-1 flex-col px-5 pt-3 pb-6 lg:overflow-auto">
					<div
						className="mx-auto w-full"
						style={{
							maxWidth: view === 0 ? "min(100%, 125dvh)" : seenFrom(view),
						}}
					>
						<TvPreview dashboard={board} data={data} stale={stale}>
							{(size) => (
								<Canvas
									{...size}
									board={board}
									selected={selected}
									unfinished={unfinished}
									onSelect={setSelected}
									onChange={update}
									onRemove={remove}
								/>
							)}
						</TvPreview>
					</div>

					<fieldset className="mx-auto mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-muted">
						<legend className="sr-only">
							See it the size a 55-inch TV looks from there
						</legend>
						{VIEWS.map(([meters, label]) => (
							<label key={meters} className="flex items-center gap-2">
								<input
									type="radio"
									name="view"
									checked={view === meters}
									onChange={() => setView(meters)}
								/>
								{label}
							</label>
						))}
					</fieldset>

					<div aria-live="polite" className="mt-3 min-h-6 text-center">
						{problem ? (
							<Problem>{problem}</Problem>
						) : (
							notice && (
								<p>
									{notice}{" "}
									{current && (
										<Link href="/screens" className="text-brand underline">
											Go to screens
										</Link>
									)}
								</p>
							)
						)}
					</div>

					<section
						aria-label="Add a widget"
						className="mt-auto grid grid-cols-2 gap-x-6 gap-y-1 pt-5 @2xl:grid-cols-4"
					>
						{WIDGET_TYPES.map((type) => (
							<button
								key={type}
								type="button"
								onClick={() => add(type)}
								className="rounded px-3 py-2 text-left hover:bg-panel"
							>
								<span className="block font-semibold text-brand">
									{`Add ${WIDGETS[type].name.toLowerCase()}`}
								</span>
								<span className="block text-muted text-sm">
									{WIDGETS[type].adds}
								</span>
							</button>
						))}
					</section>
				</main>

				<aside className="bg-panel p-6 lg:w-88 lg:shrink-0 lg:overflow-auto lg:rounded-tl-lg">
					{widget ? (
						<WidgetSettings
							key={widget.id}
							widget={widget}
							problem={problems.find((p) => p.widgetId === widget.id)?.message}
							datasets={datasets}
							dashboardId={id}
							onChange={(part, group) =>
								update(changeWidget(board, widget.id, part), group)
							}
							onRemove={() => remove(widget.id)}
						/>
					) : (
						<>
							<BoardSettings board={board} onChange={update} />
							<form
								action={deleteDashboard.bind(null, id)}
								className="mt-8"
								onSubmit={(e) => {
									if (
										!confirm(
											`Delete "${board.name}"? Screens that show it go blank.`,
										)
									) {
										e.preventDefault();
									}
								}}
							>
								<Button type="submit" kind="danger" className="px-0!">
									Delete dashboard
								</Button>
							</form>
						</>
					)}
				</aside>
			</div>
		</div>
	);
}

function Saved({
	status,
	onRetry,
}: {
	status: SaveState;
	onRetry: () => void;
}) {
	if (!("message" in status)) {
		return (
			<span role="status" className="text-muted">
				{status.state === "saved" ? "Saved" : "Saving"}
			</span>
		);
	}
	return (
		<span role="alert" className="text-alert">
			{status.message}{" "}
			<button
				type="button"
				className="underline"
				onClick={
					status.state === "conflict" ? () => location.reload() : onRetry
				}
			>
				{status.state === "conflict" ? "Reload" : "Try again"}
			</button>
		</span>
	);
}
