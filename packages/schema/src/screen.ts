import { z } from "zod";
import { dashboard } from "./dashboard.ts";
import { widgetData } from "./data.ts";

/** What a screen gets when it asks what to show. */
export const screenState = z.discriminatedUnion("state", [
	/** Nobody has added this screen yet, so it shows a code to type in. */
	z.object({ state: z.literal("pairing"), code: z.string() }),
	/** Too many screens are waiting to be added, so this one gets no code yet. */
	z.object({ state: z.literal("busy") }),
	/** Added, but without a published dashboard. */
	z.object({ state: z.literal("empty"), screen: z.string() }),
	z.object({
		state: z.literal("showing"),
		screen: z.string(),
		dashboard,
		data: z.record(z.string(), widgetData),
		/** When each dataset that has stopped updating last worked. */
		stale: z.record(z.string(), z.iso.datetime()),
	}),
]);

export type ScreenState = z.infer<typeof screenState>;
