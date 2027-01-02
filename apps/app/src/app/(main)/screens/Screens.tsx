"use client";

import type { Usage } from "@status-board/server";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import {
	addScreen,
	addScreenLink,
	deleteScreen,
	updateScreen,
} from "@/app/actions";
import { Button, Field, Problem, Used } from "@/components/ui";

type Choice = { id: string; name: string };
type Screen = {
	id: string;
	name: string;
	dashboardId: string | undefined;
	lastSeenAt: Date | undefined;
	online: boolean;
};

type Props = {
	screens: Screen[];
	dashboards: Choice[];
	usage: Usage | null;
	address: string;
	/** The code to fill in. Empty for someone who came to type one. */
	code: string | undefined;
};

const EVERY = 10_000;

export function Screens({ screens, dashboards, usage, address, code }: Props) {
	const router = useRouter();
	const [problem, setProblem] = useState("");

	// Shows screens come on and go off without a reload.
	useEffect(() => {
		const timer = setInterval(() => {
			if (!document.hidden) router.refresh();
		}, EVERY);
		return () => clearInterval(timer);
	}, [router]);

	async function change(work: ReturnType<typeof updateScreen>) {
		setProblem("");
		try {
			const result = await work;
			if (!result.ok) setProblem(result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		}
	}

	const form = (
		<AddScreen
			dashboards={dashboards}
			address={address}
			full={usage?.full ?? null}
			given={code ?? ""}
		/>
	);

	return (
		<div className="grid gap-x-16 gap-y-12 lg:grid-cols-[3fr_2fr]">
			{/* Whoever came to add a screen shouldn't have to look for the form. */}
			{code !== undefined && form}
			<section>
				<div className="flex flex-wrap items-baseline gap-x-4">
					<h1 className="font-semibold text-3xl">Screens</h1>
					<Used of={usage} />
				</div>
				{screens.length === 0 ? (
					<p className="mt-4 max-w-md text-muted leading-relaxed">
						No screens yet. Any TV or computer with a web browser can be one.
					</p>
				) : (
					<ul className="mt-6 divide-y divide-line border-line border-y">
						{screens.map((s) => (
							<li
								key={s.id}
								className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4"
							>
								<div className="min-w-40 flex-1">
									<p className="font-semibold">{s.name}</p>
									<p
										className={s.online ? "text-good" : "text-muted"}
										suppressHydrationWarning
									>
										{s.online
											? "On"
											: s.lastSeenAt
												? `Off, last seen ${s.lastSeenAt.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
												: "Not opened yet"}
									</p>
								</div>
								<select
									className="field w-auto! min-w-44"
									aria-label={`Dashboard on ${s.name}`}
									value={s.dashboardId ?? ""}
									onChange={(e) =>
										change(
											updateScreen(s.id, {
												name: s.name,
												dashboardId: e.target.value || null,
											}),
										)
									}
								>
									<option value="">Nothing</option>
									{dashboards.map((d) => (
										<option key={d.id} value={d.id}>
											{d.name}
										</option>
									))}
								</select>
								<Button
									kind="danger"
									className="px-1!"
									aria-label={`Remove ${s.name}`}
									onClick={() => {
										if (
											confirm(`Remove "${s.name}"? It stops showing anything.`)
										) {
											change(deleteScreen(s.id));
										}
									}}
								>
									Remove
								</Button>
							</li>
						))}
					</ul>
				)}
				<div className="mt-3">
					<Problem>{problem}</Problem>
				</div>
			</section>
			{code === undefined && form}
		</div>
	);
}

function AddScreen({
	dashboards,
	address,
	full,
	given,
}: {
	dashboards: Choice[];
	address: string;
	/** Why there can't be more screens, if so. */
	full: string | null;
	given: string;
}) {
	const [how, setHow] = useState<"code" | "link">("code");
	const [name, setName] = useState("");
	const filled = `${given.slice(0, 3)} ${given.slice(3)}`.trim();
	const [code, setCode] = useState(filled);
	const [dashboardId, setDashboardId] = useState(dashboards[0]?.id ?? "");
	const [problem, setProblem] = useState("");
	const [busy, setBusy] = useState(false);
	const [done, setDone] = useState<{ name: string; link?: string }>();

	async function submit(event: FormEvent) {
		event.preventDefault();
		setBusy(true);
		setProblem("");
		setDone(undefined);
		const input = { name, dashboardId: dashboardId || null };
		try {
			const result =
				how === "code"
					? await addScreen({ ...input, code })
					: await addScreenLink(input);
			if (result.ok) {
				setDone({
					name,
					...(result.value && { link: `${address}#${result.value}` }),
				});
				setName("");
				setCode("");
			} else setProblem(result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		}
		setBusy(false);
	}

	return (
		<section className="lg:order-last lg:pt-2">
			<h2 className="font-semibold text-xl">Add a screen</h2>
			{full && <p className="mt-4 leading-relaxed">{full}</p>}
			<form
				onSubmit={submit}
				hidden={full !== null}
				className="mt-4 flex flex-col gap-5"
			>
				<fieldset className="flex flex-col gap-1">
					<legend className="sr-only">How to add it</legend>
					{(
						[
							["code", "Type the code it shows"],
							["link", "Make a link to open on it"],
						] as const
					).map(([value, label]) => (
						<label key={value} className="flex items-center gap-2">
							<input
								type="radio"
								name="how"
								checked={how === value}
								onChange={() => setHow(value)}
							/>
							{label}
						</label>
					))}
				</fieldset>
				{how === "code" && (
					<>
						<p className="text-muted leading-relaxed">
							{code && code === filled ? (
								"Only add it if this is the code on your screen."
							) : (
								<>
									On the screen, open{" "}
									<strong className="break-all text-ink">
										{address.replace(/^https?:\/\//, "")}
									</strong>{" "}
									in the web browser. It shows a code.
								</>
							)}
						</p>
						<Field label="Code">
							<input
								className="field text-2xl! uppercase tracking-widest"
								value={code}
								autoComplete="off"
								autoCapitalize="characters"
								spellCheck={false}
								maxLength={9}
								required
								onChange={(e) => setCode(e.target.value)}
							/>
						</Field>
					</>
				)}
				<Field label="Name">
					<input
						className="field"
						value={name}
						maxLength={80}
						placeholder="Lobby"
						required
						onChange={(e) => setName(e.target.value)}
					/>
				</Field>
				<Field label="Dashboard">
					<select
						className="field"
						value={dashboardId}
						onChange={(e) => setDashboardId(e.target.value)}
					>
						<option value="">Nothing yet</option>
						{dashboards.map((d) => (
							<option key={d.id} value={d.id}>
								{d.name}
							</option>
						))}
					</select>
				</Field>
				<Problem>{problem}</Problem>
				<Button
					type="submit"
					kind="primary"
					className="self-start"
					disabled={busy}
				>
					{how === "code" ? "Add screen" : "Make link"}
				</Button>
			</form>
			{done && (
				<div role="status" className="mt-5 leading-relaxed">
					{done.link ? (
						<>
							<p>
								{`Open this link on ${done.name}. Anyone who has it can see the dashboard, and it can't be shown again.`}
							</p>
							<a
								href={done.link}
								target="_blank"
								rel="noreferrer"
								className="break-all text-brand underline"
							>
								{done.link}
							</a>
						</>
					) : (
						<p>{`${done.name} is added. It changes within a few seconds.`}</p>
					)}
				</div>
			)}
		</section>
	);
}
