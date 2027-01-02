import { type Dashboard, datasetOf } from "@status-board/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion, listVersions } from "@/app/actions";
import { TvPreview } from "@/components/TvPreview";
import { Button, Problem } from "@/components/ui";
import { useValues } from "./useValues";

export type Version = { number: number; content: Dashboard };

type Listed = { number: number; at: Date; by: string | undefined };

type Props = {
	id: string;
	/** Whether the screens already show what is in the editor. */
	current: boolean;
	busy: boolean;
	/** Someone else changed the dashboard, so nothing can be saved. */
	blocked: boolean;
	/** Returns what went wrong, if anything. */
	onRestore: (version: Version) => Promise<string>;
	onEdit: (version: Version, onScreens: boolean) => void;
};

const OFFLINE = "Can't reach the server. Try again.";

const published = ({ at, by }: Listed) =>
	`${at.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}${by ? ` by ${by}` : ""}`;

/** Takes the place of the canvas and its settings. */
export function Versions(props: Props) {
	const { id, current, busy, blocked, onRestore, onEdit } = props;
	const [list, setList] = useState<Listed[]>();
	const [more, setMore] = useState(false);
	const [loading, setLoading] = useState(false);
	const [chosen, setChosen] = useState<number>();
	const [shown, setShown] = useState<Version & { withoutData: number }>();
	const [problem, setProblem] = useState("");
	/** The last one asked for. Answers to earlier questions are too late. */
	const asked = useRef<number>(undefined);
	const preview = useRef<HTMLDivElement>(null);

	const look = useCallback(
		async (number: number) => {
			asked.current = number;
			setChosen(number);
			setProblem("");
			try {
				const result = await getVersion(id, number);
				if (asked.current !== number) return;
				if (result.ok) setShown({ number, ...result.value });
				else setProblem(result.message);
			} catch {
				if (asked.current === number) setProblem(OFFLINE);
			}
		},
		[id],
	);

	const load = useCallback(
		async (before?: number) => {
			setLoading(true);
			setProblem("");
			try {
				const result = await listVersions(id, before);
				if (result.ok) {
					const { versions, more } = result.value;
					setList((l) =>
						before === undefined ? versions : [...(l ?? []), ...versions],
					);
					setMore(more);
					const [newest] = versions;
					if (before === undefined && newest) look(newest.number);
				} else setProblem(result.message);
			} catch {
				setProblem(OFFLINE);
			}
			setLoading(false);
		},
		[id, look],
	);

	useEffect(() => {
		load();
	}, [load]);

	const { data, stale } = useValues([
		...new Set(
			shown?.content.widgets.map(datasetOf).filter((d) => d !== undefined),
		),
	]);

	const newest = list?.[0]?.number;
	const details = list?.find((v) => v.number === shown?.number);
	const onScreens = shown?.number === newest;
	const waiting = busy || shown?.number !== chosen;
	return (
		<div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
			<main className="@container flex min-w-0 flex-1 flex-col px-5 pt-3 pb-6 lg:overflow-auto">
				{shown && details && (
					<div
						ref={preview}
						className="mx-auto w-full max-w-[min(100%,125dvh)]"
					>
						<TvPreview dashboard={shown.content} data={data} stale={stale} />
						<div className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-4">
							<div className="min-w-60 flex-1">
								<h2 className="font-semibold text-xl">
									{`Version ${shown.number}`}
								</h2>
								<p className="text-muted">{published(details)}</p>
								{shown.withoutData > 0 && (
									<p className="mt-2 text-alert">
										{shown.withoutData === 1
											? "The data of one widget was deleted since, so it stays empty until you choose other data."
											: `The data of ${shown.withoutData} widgets was deleted since, so they stay empty until you choose other data.`}
									</p>
								)}
								{onScreens && (
									<p className="mt-2">Screens show this one now.</p>
								)}
								{!onScreens && !current && (
									<p className="mt-2">
										You have changes that aren't published. Putting this on
										screens leaves them in the editor.
									</p>
								)}
							</div>
							<div className="flex flex-wrap gap-3">
								{!(onScreens && current) && (
									<Button
										disabled={waiting || blocked}
										onClick={() => onEdit(shown, onScreens)}
									>
										Open in the editor
									</Button>
								)}
								{!onScreens && (
									<Button
										kind="primary"
										disabled={waiting || blocked}
										onClick={async () => {
											setProblem("");
											setProblem(await onRestore(shown));
										}}
									>
										Put on screens
									</Button>
								)}
							</div>
						</div>
					</div>
				)}
				<div className="mt-3 text-center">
					<Problem>{problem}</Problem>
				</div>
			</main>

			<aside className="bg-panel p-6 lg:w-88 lg:shrink-0 lg:overflow-auto lg:rounded-tl-lg">
				<h2 className="font-semibold text-xl">Versions</h2>
				<p className="mt-2 text-muted leading-relaxed">
					{list?.length === 0
						? "Nothing is published yet. Each time you publish, a copy is kept here."
						: "Each time you publish, a copy is kept here. Bringing one back adds it as a new version."}
				</p>
				{list && list.length > 0 && (
					<ul className="-mx-3 mt-4 flex flex-col gap-1">
						{list.map((version) => (
							<li key={version.number}>
								<button
									type="button"
									aria-pressed={version.number === chosen}
									disabled={busy}
									onClick={() => {
										// On a phone it's above the list.
										preview.current?.scrollIntoView({ block: "nearest" });
										look(version.number);
									}}
									className="w-full rounded px-3 py-2 text-left hover:bg-field aria-pressed:bg-field"
								>
									<span className="flex justify-between gap-3">
										<span className="font-semibold text-brand">
											{`Version ${version.number}`}
										</span>
										{version.number === newest && (
											<span className="text-good">On screens</span>
										)}
									</span>
									<span className="block text-muted text-sm">
										{published(version)}
									</span>
								</button>
							</li>
						))}
					</ul>
				)}
				{more && (
					<Button
						className="mt-4"
						disabled={loading}
						onClick={() => load(list?.at(-1)?.number)}
					>
						Show older ones
					</Button>
				)}
			</aside>
		</div>
	);
}
