import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { UserError } from "./errors.ts";
import { about, count, report } from "./report.ts";

let errors: string[];
let lines: string[];

beforeEach(() => {
	errors = [];
	lines = [];
	vi.spyOn(console, "error").mockImplementation((line) => errors.push(line));
	vi.spyOn(console, "log").mockImplementation((line) => lines.push(line));
	vi.stubEnv("VERCEL", "1");
	vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123abc");
});
afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe("writing down errors", () => {
	it("says what happened, where and in which release", () => {
		const cause = Object.assign(new Error("gone"), { code: "57P01" });
		const error = Object.assign(new Error("no", { cause }), {
			table: "Screen",
		});
		report("request_failed", error, { method: "GET", route: "/api/screen" });
		expect(errors).toHaveLength(1);
		expect(JSON.parse(errors[0] ?? "")).toMatchObject({
			event: "request_failed",
			method: "GET",
			route: "/api/screen",
			release: "0123abc",
			error: {
				name: "Error",
				table: "Screen",
				stack: expect.arrayContaining([
					expect.stringContaining("report.test.ts:"),
				]),
				cause: { code: "57P01" },
			},
		});
	});

	it("records an error once, with what was learned on the way up", async () => {
		const error = new Error("no");
		const work = about({ screen: "s1" }, () =>
			about({ dataset: "d1" }, () => Promise.reject(error)),
		);
		await expect(work).rejects.toBe(error);
		report("request_failed", error);
		report("unexpected_error", error);
		expect(errors).toHaveLength(1);
		expect(JSON.parse(errors[0] ?? "")).toMatchObject({
			screen: "s1",
			dataset: "d1",
		});
	});

	it.each(["1", ""])("leaves out everything private (VERCEL=%j)", (vercel) => {
		vi.stubEnv("VERCEL", vercel);
		const secrets = [
			"sb_push_abcdefghijklmnop",
			"https://example.com/feed?key=hunter2",
			"ada@example.com",
			"K7M4QX",
			"Bearer abc.def",
		];
		for (const secret of secrets) {
			const parsing = (() => {
				try {
					return JSON.parse(`${secret} {`);
				} catch (error) {
					return error;
				}
			})();
			for (const error of [
				new Error(secret),
				new Error(`two lines\n    at ${secret} (/a.js:1:2)`),
				new Error("outside", { cause: new UserError(secret) }),
				Object.assign(new Error("no"), {
					name: secret,
					code: secret.toLowerCase(),
					table: `${secret} `,
					detail: `Key (email)=(${secret}) already exists.`,
					headers: { authorization: secret },
					query: secret,
				}),
				z.enum(["a"]).safeParse(secret).error,
				z.strictObject({}).safeParse({ [secret]: 1 }).error,
				parsing,
				secret,
				{ secret },
			]) {
				report("request_failed", error);
			}
			expect(errors).toHaveLength(9);
			const text = errors.splice(0).join("\n").toLowerCase();
			expect(text).not.toContain(secret.toLowerCase());
			expect(text).not.toContain("hunter2");
		}
	});

	it("is text for people on your own server, without numbers", () => {
		vi.stubEnv("VERCEL", "");
		const cause = Object.assign(new TypeError("no"), { code: "ECONNREFUSED" });
		report("refresh_failed", new Error("no", { cause }), { dataset: "d1" });
		count("refreshes", { worked: 1 });
		expect(lines).toEqual([]);
		expect(errors[0]).toMatch(
			/^Couldn't refresh data\. dataset=d1\nError\n {4}at .*report\.test\.ts:\d+:\d+\)?\n/,
		);
		expect(errors[0]).toMatch(
			/\n {2}caused by TypeError code=ECONNREFUSED\n {4}at .*report\.test\.ts/,
		);
	});
});

it("writes numbers as JSON on Vercel", () => {
	count("refreshes", { worked: 2, late: 0 });
	expect(lines).toEqual(['{"event":"refreshes","worked":2,"late":0}']);
});
