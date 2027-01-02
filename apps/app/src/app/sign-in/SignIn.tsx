"use client";

import icon from "@status-board/brand/icon.svg";
import Image from "next/image";
import { type FormEvent, useState } from "react";
import { Button, Field, Problem } from "@/components/ui";
import { INVITATION_HEADER } from "@/lib/auth/invitation";

type Props = {
	/** Nobody has an account yet, so this visitor sets up the server. */
	firstUser: boolean;
	canSignUp: boolean;
	/** Where to go afterwards. */
	next?: string;
	invitation?: { id: string; email: string; team: string; inviter: string };
};

export function SignIn({
	firstUser,
	canSignUp,
	next = "/",
	invitation,
}: Props) {
	const [creating, setCreating] = useState(firstUser || !!invitation);
	const [problem, setProblem] = useState("");
	const [busy, setBusy] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setProblem("");
		const form = new FormData(event.currentTarget);
		try {
			const response = await fetch(
				`/api/auth/${creating ? "sign-up" : "sign-in"}/email`,
				{
					method: "POST",
					headers: {
						"content-type": "application/json",
						...(invitation && { [INVITATION_HEADER]: invitation.id }),
					},
					body: JSON.stringify(Object.fromEntries(form)),
				},
			);
			if (response.ok) {
				location.assign(next);
				return;
			}
			const reply = await response.json().catch(() => null);
			setProblem(
				response.status === 429
					? "Too many tries. Wait a minute, then try again."
					: (reply?.message ?? "That didn't work. Try again."),
			);
		} catch {
			setProblem("Can't reach the server. Check your connection.");
		}
		setBusy(false);
	}

	return (
		<main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
			<Image src={icon} alt="" width={56} height={56} unoptimized />
			<h1 className="mt-6 font-semibold text-3xl">
				{firstUser
					? "Set up Status Board"
					: invitation
						? `Join ${invitation.team}`
						: creating
							? "Create an account"
							: "Sign in"}
			</h1>
			{firstUser && (
				<p className="mt-2 text-muted leading-relaxed">
					You're the first one here. This account will run the server.
				</p>
			)}
			{invitation && (
				<p className="mt-2 text-muted leading-relaxed">
					{invitation.inviter} invited you. Choose a password to get started.
				</p>
			)}
			<form onSubmit={submit} className="mt-7 flex flex-col gap-5">
				{creating && (
					<Field label="Your name">
						<input name="name" className="field" autoComplete="name" required />
					</Field>
				)}
				<Field label="Email">
					<input
						name="email"
						type="email"
						className="field"
						autoComplete="email"
						defaultValue={invitation?.email}
						readOnly={!!invitation}
						required
					/>
				</Field>
				<Field label="Password" hint={creating && "At least 10 characters"}>
					<input
						name="password"
						type="password"
						className="field"
						autoComplete={creating ? "new-password" : "current-password"}
						minLength={creating ? 10 : undefined}
						required
					/>
				</Field>
				<Problem>{problem}</Problem>
				<Button type="submit" kind="primary" disabled={busy}>
					{creating ? "Create account" : "Sign in"}
				</Button>
				{canSignUp && !firstUser && (
					<Button kind="quiet" onClick={() => setCreating(!creating)}>
						{creating ? "I already have an account" : "Create an account"}
					</Button>
				)}
			</form>
		</main>
	);
}
