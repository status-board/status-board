"use client";

import { type FormEvent, useState } from "react";
import { Button, Field, Note, Problem } from "@/components/ui";

export function NewPassword({
	token,
	email,
}: {
	token: string;
	email: string;
}) {
	const [problem, setProblem] = useState("");
	const [busy, setBusy] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setProblem("");
		const newPassword = new FormData(event.currentTarget).get("password");
		try {
			const response = await fetch("/api/auth/reset-password", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ token, newPassword }),
			});
			if (response.ok) {
				location.assign("/sign-in");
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
		<Note title="Choose a new password">
			<p>{`For ${email}. You sign in with it next, and are signed out everywhere else.`}</p>
			<form onSubmit={submit} className="mt-7 flex flex-col gap-5 text-ink">
				{/* So that password managers save it for the right account. */}
				<input type="hidden" autoComplete="username" value={email} readOnly />
				<Field label="New password" hint="At least 10 characters">
					<input
						name="password"
						type="password"
						className="field"
						autoComplete="new-password"
						minLength={10}
						required
					/>
				</Field>
				<Problem>{problem}</Problem>
				<Button type="submit" kind="primary" disabled={busy}>
					Save password
				</Button>
			</form>
		</Note>
	);
}
