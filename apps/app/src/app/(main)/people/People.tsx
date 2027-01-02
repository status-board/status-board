"use client";

import { type FormEvent, useState } from "react";
import {
	cancelInvite,
	deletePerson,
	invitePerson,
	makeResetLink,
} from "@/app/actions";
import { Button, Field, Problem } from "@/components/ui";
import type { Person } from "@/lib/auth/people";

type Invitation = { id: string; email: string; expiresAt: Date; link: string };

type Props = {
	people: Person[];
	invitations: Invitation[];
	self: string;
	canInvite: boolean;
};

const ROLES: Record<string, string> = {
	owner: "Runs the server",
	admin: "Can invite people",
};

export function People({ people, invitations, self, canInvite }: Props) {
	const [problem, setProblem] = useState("");

	const [reset, setReset] = useState<{ userId: string; link: string }>();

	async function makeReset(userId: string) {
		setProblem("");
		setReset(undefined);
		try {
			const result = await makeResetLink(userId);
			if (result.ok) setReset({ userId, link: result.value });
			else setProblem(result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		}
	}

	async function change(work: ReturnType<typeof deletePerson>) {
		setProblem("");
		try {
			const result = await work;
			if (!result.ok) setProblem(result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		}
	}

	return (
		<div className="grid gap-x-16 gap-y-12 lg:grid-cols-[3fr_2fr]">
			<section>
				<h1 className="font-semibold text-3xl">People</h1>
				<p className="mt-2 max-w-md text-muted leading-relaxed">
					Everyone here can change all dashboards, data and screens.
				</p>
				<ul className="mt-6 divide-y divide-line border-line border-y">
					{people.map((p) => (
						<li
							key={p.userId}
							className="flex flex-wrap items-center gap-x-5 gap-y-1 py-4"
						>
							<div className="min-w-40 flex-1">
								<p className="font-semibold">
									{p.name}
									{p.userId === self && (
										<span className="font-normal text-muted"> (you)</span>
									)}
								</p>
								<p className="break-all text-muted">{p.email}</p>
							</div>
							{ROLES[p.role] && <p className="text-muted">{ROLES[p.role]}</p>}
							{canInvite && p.role !== "owner" && p.userId !== self && (
								<div className="flex gap-4">
									<Button
										kind="quiet"
										className="px-1!"
										aria-label={`Reset the password of ${p.name}`}
										onClick={() => makeReset(p.userId)}
									>
										Reset password
									</Button>
									<Button
										kind="danger"
										className="px-1!"
										aria-label={`Remove ${p.name}`}
										onClick={() => {
											if (
												confirm(
													`Remove ${p.name}? They can't sign in any more. What they made stays.`,
												)
											) {
												change(deletePerson(p.userId));
											}
										}}
									>
										Remove
									</Button>
								</div>
							)}
							{reset?.userId === p.userId && (
								<div role="status" className="w-full leading-relaxed">
									<p>
										{`Send this link to ${p.name} to choose a new password. It works once, within a day, and can't be shown again.`}
									</p>
									<p className="select-all break-all text-brand">
										{reset.link}
									</p>
								</div>
							)}
						</li>
					))}
				</ul>
				{invitations.length > 0 && (
					<>
						<h2 className="mt-10 font-semibold text-xl">Invited</h2>
						<ul className="mt-4 divide-y divide-line border-line border-y">
							{invitations.map((i) => (
								<li
									key={i.id}
									className="flex flex-wrap items-center gap-x-5 gap-y-1 py-4"
								>
									<div className="min-w-40 flex-1">
										<p className="break-all font-semibold">{i.email}</p>
										<p className="text-muted" suppressHydrationWarning>
											{`Works until ${i.expiresAt.toLocaleDateString(undefined, { dateStyle: "medium" })}`}
										</p>
										<p className="select-all break-all text-muted text-sm">
											{i.link}
										</p>
									</div>
									<Button
										kind="danger"
										className="px-1!"
										aria-label={`Cancel the invitation for ${i.email}`}
										onClick={() => change(cancelInvite(i.id))}
									>
										Cancel
									</Button>
								</li>
							))}
						</ul>
					</>
				)}
				<div className="mt-3">
					<Problem>{problem}</Problem>
				</div>
			</section>
			{canInvite && <Invite />}
		</div>
	);
}

function Invite() {
	const [email, setEmail] = useState("");
	const [admin, setAdmin] = useState(false);
	const [problem, setProblem] = useState("");
	const [busy, setBusy] = useState(false);
	const [done, setDone] = useState<{ email: string; link: string }>();

	async function submit(event: FormEvent) {
		event.preventDefault();
		setBusy(true);
		setProblem("");
		setDone(undefined);
		try {
			const result = await invitePerson({ email, admin });
			if (result.ok) {
				setDone({ email, link: result.value });
				setEmail("");
				setAdmin(false);
			} else setProblem(result.fields?.email ?? result.message);
		} catch {
			setProblem("Can't reach the server. Try again.");
		}
		setBusy(false);
	}

	return (
		<section className="lg:pt-2">
			<h2 className="font-semibold text-xl">Invite someone</h2>
			<form onSubmit={submit} className="mt-4 flex flex-col gap-5">
				<Field label="Their email">
					<input
						type="email"
						className="field"
						value={email}
						autoComplete="off"
						required
						onChange={(e) => setEmail(e.target.value)}
					/>
				</Field>
				<label className="flex items-center gap-2">
					<input
						type="checkbox"
						checked={admin}
						onChange={(e) => setAdmin(e.target.checked)}
					/>
					Can also invite and remove people
				</label>
				<Problem>{problem}</Problem>
				<Button
					type="submit"
					kind="primary"
					className="self-start"
					disabled={busy}
				>
					Make link
				</Button>
			</form>
			{done && (
				<div role="status" className="mt-5 leading-relaxed">
					<p>
						{`Send this link to ${done.email}. It works once, and anyone who has it can use it.`}
					</p>
					<p className="mt-1 select-all break-all text-brand">{done.link}</p>
				</div>
			)}
		</section>
	);
}
