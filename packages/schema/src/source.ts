import { z } from "zod";
import { type DataKind, widgetData } from "./data.ts";

/**
 * Where a dataset gets its data. Secrets aren't part of this: the server keeps
 * them encrypted in a separate place and never sends them back.
 */
const webUrl = z.url({
	protocol: /^https?$/,
	message: "Enter an address that starts with http:// or https://",
});

/** Dots and numbers, such as `data.items.0.count`. Empty means the whole reply. */
const path = z.string().trim().max(300);
const required = path.min(1, "Say where to find this in the reply");

export const jsonMapping = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("number"),
		value: path,
		previous: path.optional(),
		unit: z.string().max(12).optional(),
	}),
	z.object({
		kind: z.literal("series"),
		rows: path,
		x: required,
		lines: z
			.array(z.object({ name: z.string().trim().min(1), y: required }))
			.min(1)
			.max(3),
	}),
	z.object({
		kind: z.literal("table"),
		rows: path,
		columns: z
			.array(z.object({ name: z.string().trim().min(1), value: required }))
			.min(1)
			.max(8),
	}),
	z.object({
		kind: z.literal("status"),
		rows: path,
		name: required,
		state: required,
		detail: path.optional(),
	}),
]);

export type JsonMapping = z.infer<typeof jsonMapping>;

export const source = z.discriminatedUnion("type", [
	/** Typed in by hand. */
	z.object({ type: z.literal("fixed"), data: widgetData }),
	/** Sent to us by something else. */
	z.object({
		type: z.literal("push"),
		kind: z.enum(["number", "series", "table", "status", "events"]),
	}),
	z.object({ type: z.literal("json"), url: webUrl, mapping: jsonMapping }),
	z.object({
		type: z.literal("uptime"),
		sites: z
			.array(z.object({ name: z.string().trim().min(1), url: webUrl }))
			.min(1)
			.max(20),
	}),
	z.object({
		type: z.literal("calendar"),
		url: webUrl,
		days: z.int().min(1).max(60).default(14),
	}),
	z.object({
		type: z.literal("github"),
		repo: z
			.string()
			.trim()
			.regex(
				/^(?!\.+\/)[\w.-]+\/(?!\.+$)[\w.-]+$/,
				"Write it as owner/repository",
			),
		show: z.enum(["pull-requests", "issues", "checks"]),
	}),
]);

export type Source = z.infer<typeof source>;
export type SourceType = Source["type"];

export function sourceKind(source: Source): DataKind {
	switch (source.type) {
		case "fixed":
			return source.data.kind;
		case "push":
			return source.kind;
		case "json":
			return source.mapping.kind;
		case "uptime":
			return "status";
		case "calendar":
			return "events";
		case "github":
			return source.show === "checks" ? "status" : "number";
	}
}

/** Whether we have to go and get the data, rather than being given it. */
export const isFetched = (type: SourceType) =>
	type !== "fixed" && type !== "push";

/** Seconds between refreshes that people can choose. */
export const REFRESH_SECONDS = [30, 60, 300, 900, 3600, 21_600] as const;

/** The names of secret headers or tokens, with their values. */
export const secrets = z
	.record(
		z.string().regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers and dashes"),
		z
			.string()
			.min(1)
			.max(8192)
			// A line break here could add headers of its own.
			.regex(/^[^\r\n]*$/, "This can't contain line breaks"),
	)
	.refine((s) => Object.keys(s).length <= 10, "Use at most 10 headers");

export type Secrets = z.infer<typeof secrets>;
