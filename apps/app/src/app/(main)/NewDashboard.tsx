"use client";

import { type ComponentProps, useActionState } from "react";
import { createDashboard } from "@/app/actions";
import { Button, Problem } from "@/components/ui";

type Props = Pick<ComponentProps<typeof Button>, "kind" | "children"> & {
	from: Parameters<typeof createDashboard>[0];
};

export function NewDashboard({ from, ...button }: Props) {
	const [problem, create, busy] = useActionState(
		createDashboard.bind(null, from),
		"",
	);
	return (
		<form action={create} className="flex max-w-sm flex-col items-start gap-2">
			<Button type="submit" disabled={busy} {...button} />
			<Problem>{problem}</Problem>
		</form>
	);
}
