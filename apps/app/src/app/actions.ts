"use server";

import {
	dashboard as dashboardFormat,
	secrets as secretsFormat,
	source as sourceFormat,
	type WidgetData,
} from "@status-board/schema";
import {
	blankDashboard,
	datasetInput,
	isConflict,
	isUserError,
} from "@status-board/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { type Member, namesOf, requireMember } from "@/lib/auth";
import { auth } from "@/lib/auth/better-auth";
import {
	cancelInvitation,
	invite,
	removePerson,
	resetPassword,
} from "@/lib/auth/people";
import { core } from "@/lib/core";
import { createExample } from "@/lib/example";
import { settings } from "@/lib/settings";

export type Result<T> =
	| { ok: true; value: T }
	| {
			ok: false;
			message: string;
			/** Messages for single fields, by path, such as `source.url`. */
			fields?: Record<string, string>;
			/** Someone else saved first. */
			conflict?: boolean;
	  };

/**
 * Anyone can call these functions with anything, so each one checks who is
 * asking and what they sent.
 */
async function run<T>(
	work: (member: Member) => Promise<T>,
): Promise<Result<T>> {
	const member = await requireMember();
	try {
		return { ok: true, value: await work(member) };
	} catch (error) {
		if (error instanceof z.ZodError) {
			const fields: Record<string, string> = {};
			for (const { path, message } of error.issues) {
				fields[path.join(".")] ??= message;
			}
			return { ok: false, message: "Check the marked fields.", fields };
		}
		if (isUserError(error)) {
			return {
				ok: false,
				message: error.message,
				...(isConflict(error) && { conflict: true }),
			};
		}
		throw error;
	}
}

const id = z.string().min(1).max(64);
const revision = z.int();
const versionNumber = z.int();

/** Opens the new dashboard. Only returns if it couldn't be made. */
export async function createDashboard(from: "blank" | "example") {
	const result = await run(({ orgId }) =>
		z.enum(["blank", "example"]).parse(from) === "example"
			? createExample(orgId)
			: core().dashboards.create(orgId, blankDashboard("New dashboard")),
	);
	if (result.ok) redirect(`/dashboards/${result.value}`);
	return result.message;
}

export async function saveDashboard(
	dashboardId: string,
	from: number,
	draft: unknown,
) {
	return run(({ orgId }) =>
		core().dashboards.save(
			orgId,
			id.parse(dashboardId),
			revision.parse(from),
			dashboardFormat.parse(draft),
		),
	);
}

export async function publishDashboard(dashboardId: string, from: number) {
	return run(({ orgId, userId }) =>
		core().dashboards.publish(
			orgId,
			id.parse(dashboardId),
			revision.parse(from),
			userId,
		),
	);
}

/** The published versions, newest first. Starts below `before` if it's given. */
export async function listVersions(dashboardId: string, before?: number) {
	return run(async ({ orgId }) => {
		const { versions, more } = await core().dashboards.versions(
			orgId,
			id.parse(dashboardId),
			versionNumber.optional().parse(before),
		);
		const names = await namesOf(versions.map((v) => v.publishedBy));
		return {
			versions: versions.map(({ number, at, publishedBy }) => ({
				number,
				at,
				by: names.get(publishedBy),
			})),
			more,
		};
	});
}

export async function getVersion(dashboardId: string, number: number) {
	return run(({ orgId }) =>
		core().dashboards.version(
			orgId,
			id.parse(dashboardId),
			versionNumber.parse(number),
		),
	);
}

export async function restoreVersion(
	dashboardId: string,
	from: number,
	number: number,
) {
	return run(({ orgId, userId }) =>
		core().dashboards.restore(
			orgId,
			id.parse(dashboardId),
			revision.parse(from),
			versionNumber.parse(number),
			userId,
		),
	);
}

export async function deleteDashboard(dashboardId: string) {
	const { orgId } = await requireMember();
	await core().dashboards.remove(orgId, id.parse(dashboardId));
	redirect("/");
}

/** Saves new data, or changes to it. Returns its id. */
export async function saveDataset(datasetId: string | null, input: unknown) {
	return run(async ({ orgId }) => {
		const parsed = datasetInput.parse(input);
		revalidatePath("/data");
		if (datasetId === null) return core().datasets.create(orgId, parsed);
		await core().datasets.update(orgId, id.parse(datasetId), parsed);
		return datasetId;
	});
}

const attempt = z.object({
	source: sourceFormat,
	secrets: secretsFormat.optional(),
});

export async function tryDataset(
	datasetId: string | null,
	input: unknown,
): Promise<Result<WidgetData>> {
	return run(({ orgId }) =>
		core().datasets.tryOut(
			orgId,
			attempt.parse(input),
			datasetId === null ? undefined : id.parse(datasetId),
		),
	);
}

const address = z.object({
	url: z.url({
		protocol: /^https?$/,
		message: "Enter an address that starts with http:// or https://",
	}),
	secrets: secretsFormat.optional(),
});

/** Gets a whole JSON reply, so that people can point at the parts they need. */
export async function lookAtReply(datasetId: string | null, input: unknown) {
	return run(({ orgId }) =>
		core().datasets.look(
			orgId,
			address.parse(input),
			datasetId === null ? undefined : id.parse(datasetId),
		),
	);
}

export async function deleteDataset(datasetId: string) {
	return run(async ({ orgId }) => {
		await core().datasets.remove(orgId, id.parse(datasetId));
		revalidatePath("/data");
	});
}

export async function createPushToken(datasetId: string) {
	return run(({ orgId }) =>
		core().datasets.createPushToken(orgId, id.parse(datasetId)),
	);
}

const screenInput = z.object({
	name: z.string(),
	dashboardId: id.nullable(),
});

export async function addScreen(input: unknown) {
	return run(async ({ orgId }) => {
		const screen = screenInput.extend({ code: z.string() }).parse(input);
		await core().screens.add(orgId, screen);
		revalidatePath("/screens");
	});
}

/** Returns the token that goes in the link. */
export async function addScreenLink(input: unknown) {
	return run(async ({ orgId }) => {
		const token = await core().screens.addLink(orgId, screenInput.parse(input));
		revalidatePath("/screens");
		return token;
	});
}

export async function updateScreen(screenId: string, input: unknown) {
	return run(async ({ orgId }) => {
		await core().screens.update(
			orgId,
			id.parse(screenId),
			screenInput.parse(input),
		);
		revalidatePath("/screens");
	});
}

export async function deleteScreen(screenId: string) {
	return run(async ({ orgId }) => {
		await core().screens.remove(orgId, id.parse(screenId));
		revalidatePath("/screens");
	});
}

/** For our own accounts only. With Clerk, people are managed in its own pages. */
async function runForPeople<T>(work: (member: Member) => Promise<T>) {
	if (settings().hosted) notFound();
	return run(work);
}

const invitationInput = z.object({
	email: z.email("Enter an email address."),
	admin: z.boolean(),
});

/** Returns the link to send to them. */
export async function invitePerson(input: unknown) {
	return runForPeople(async (member) => {
		const link = await invite(member, invitationInput.parse(input));
		revalidatePath("/people");
		return link;
	});
}

export async function cancelInvite(invitationId: string) {
	return runForPeople(async () => {
		await cancelInvitation(id.parse(invitationId));
		revalidatePath("/people");
	});
}

/** Returns the link to send to them. */
export async function makeResetLink(userId: string) {
	return runForPeople((member) => resetPassword(member, id.parse(userId)));
}

export async function deletePerson(userId: string) {
	return runForPeople(async (member) => {
		await removePerson(member, id.parse(userId));
		revalidatePath("/people");
	});
}

export async function signOut() {
	await auth().api.signOut({ headers: await headers() });
	redirect("/sign-in");
}
