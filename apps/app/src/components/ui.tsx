import type { Usage } from "@status-board/server";
import type { ComponentProps, ReactNode } from "react";

const KINDS = {
	primary: "bg-brand text-on-brand hover:opacity-90",
	plain: "border border-line bg-panel hover:bg-field",
	quiet: "text-brand hover:underline",
	danger: "text-alert hover:underline",
} as const;

type Kind = keyof typeof KINDS;

export const buttonClass = (kind: Kind = "plain") =>
	`inline-flex min-h-10 items-center justify-center gap-2 rounded px-4 font-semibold text-[0.9375rem] disabled:cursor-default disabled:opacity-50 ${KINDS[kind]}`;

export function Button({
	kind = "plain",
	className = "",
	...props
}: ComponentProps<"button"> & { kind?: Kind }) {
	return (
		<button
			type="button"
			{...props}
			className={`${buttonClass(kind)} ${className}`}
		/>
	);
}

/** A label with its input. The input has to be the only control inside. */
export function Field({
	label,
	hint,
	error,
	children,
}: {
	label: string;
	hint?: ReactNode;
	error?: string | undefined;
	children: ReactNode;
}) {
	return (
		<div>
			{/* biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in. */}
			<label className="block">
				<span className="mb-1 block font-semibold text-[0.9375rem]">
					{label}
				</span>
				{children}
			</label>
			{error ? (
				<p className="mt-1 text-alert text-sm">{error}</p>
			) : (
				hint && <p className="mt-1 text-muted text-sm">{hint}</p>
			)}
		</div>
	);
}

/** How much of a limit is used. Nothing where there are no limits. */
export function Used({ of }: { of: Usage | null }) {
	return of && <p className="text-muted">{`${of.used} of ${of.limit} used`}</p>;
}

/** The title of a list, with a way to add to it while there is room. */
export function ListTitle({
	title,
	usage,
	add,
}: {
	title: string;
	usage: Usage | null;
	add: ReactNode;
}) {
	return (
		<>
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-wrap items-baseline gap-x-4">
					<h1 className="font-semibold text-3xl">{title}</h1>
					<Used of={usage} />
				</div>
				{!usage?.full && add}
			</div>
			{usage?.full && <p className="mt-3 leading-relaxed">{usage.full}</p>}
		</>
	);
}

/** Something went wrong. Read out by screen readers as soon as it appears. */
export function Problem({ children }: { children: ReactNode }) {
	if (!children) return null;
	return (
		<p role="alert" className="text-alert">
			{children}
		</p>
	);
}

/** A page with only a few words on it, for people who aren't signed in. */
export function Note({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
			<h1 className="font-semibold text-3xl">{title}</h1>
			<div className="mt-3 text-muted leading-relaxed">{children}</div>
		</main>
	);
}

export function Empty({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<div className="max-w-xl py-10">
			<h1 className="font-semibold text-xl">{title}</h1>
			<div className="mt-2 flex flex-col items-start gap-5 text-muted leading-relaxed">
				{children}
			</div>
		</div>
	);
}
