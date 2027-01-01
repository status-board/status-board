import type { Source, WidgetData } from "@status-board/schema";
import { z } from "zod";
import { UserError } from "../errors.ts";
import { expectSuccess, type Http } from "./http.ts";

const count = z.object({ total_count: z.number() });
const repository = z.object({ default_branch: z.string() });
const runs = z.object({
	workflow_runs: z.array(
		z.object({
			name: z.string().nullish(),
			workflow_id: z.number(),
			status: z.string().nullable(),
			conclusion: z.string().nullable(),
		}),
	),
});

const STATE: Record<string, "ok" | "down"> = {
	success: "ok",
	failure: "down",
	timed_out: "down",
	startup_failure: "down",
};

export async function readGithub(
	{ repo, show }: Extract<Source, { type: "github" }>,
	token: string | undefined,
	http: Http,
): Promise<WidgetData> {
	const get = async <T>(path: string, shape: z.ZodType<T>): Promise<T> => {
		const reply = await http(`https://api.github.com${path}`, {
			headers: {
				accept: "application/vnd.github+json",
				...(token && { authorization: `Bearer ${token}` }),
			},
		});
		if (reply.status === 404 || reply.status === 422) {
			throw new UserError(
				"GitHub can't find that repository. If it's private, add a token that can read it.",
			);
		}
		if (reply.status === 403 || reply.status === 429) {
			throw new UserError(
				token
					? "GitHub says we ask too often, or the token can't read this."
					: "GitHub limits how often we can ask without a token. Add one.",
			);
		}
		expectSuccess(reply);
		return shape.parse(JSON.parse(reply.text));
	};

	if (show !== "checks") {
		const type = show === "issues" ? "issue" : "pr";
		const query = encodeURIComponent(`repo:${repo} is:${type} is:open`);
		const { total_count } = await get(
			`/search/issues?q=${query}&per_page=1`,
			count,
		);
		return { kind: "number", value: total_count };
	}

	const { default_branch } = await get(`/repos/${repo}`, repository);
	const { workflow_runs } = await get(
		`/repos/${repo}/actions/runs?branch=${encodeURIComponent(default_branch)}&per_page=100`,
		runs,
	);
	// Newest first, so the first finished run of each workflow is the one to show.
	const latest = new Map<number, (typeof workflow_runs)[number]>();
	const running = new Set<number>();
	for (const run of workflow_runs) {
		if (latest.has(run.workflow_id)) continue;
		if (run.status === "completed") latest.set(run.workflow_id, run);
		else running.add(run.workflow_id);
	}
	return {
		kind: "status",
		items: [...latest].map(([id, run]) => ({
			name: run.name ?? "Workflow",
			state: STATE[run.conclusion ?? ""] ?? "unknown",
			detail: running.has(id)
				? "Running"
				: (run.conclusion ?? "unknown").replaceAll("_", " "),
		})),
	};
}
