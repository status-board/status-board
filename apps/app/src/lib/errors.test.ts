import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { requestFailed, tidyErrors } from "./errors";

const write = vi.fn();
const original = console.error;
const limit = Error.stackTraceLimit;

beforeEach(() => {
	vi.stubEnv("VERCEL", "1");
	console.error = write;
	tidyErrors();
});
afterEach(() => {
	console.error = original;
	Error.stackTraceLimit = limit;
	write.mockClear();
	vi.unstubAllEnvs();
});

const fail = (error: unknown, path: string, routePath: string) =>
	requestFailed(
		error,
		{
			path,
			method: "GET",
			headers: { authorization: "Bearer secret", cookie: "secret" },
		},
		{
			routerKind: "App Router",
			routePath,
			routeType: "render",
			renderSource: "react-server-components",
			revalidateReason: undefined,
		},
	);
const written = () => write.mock.calls.map(([line]) => JSON.parse(line));

it("records the route and the id, and never the address or the headers", () => {
	const id = "0198d2a4-5b6c-7def-8123-456789abcdef";
	fail(new Error("secret"), `/data/${id}?token=secret`, "/data/[id]");
	fail(new Error("secret"), "/reset/secret", "/reset/[token]");
	fail(new Error("secret"), `/join/${id}`, "/join/[id]");
	expect(written()).toMatchObject([
		{ event: "request_failed", route: "/data/[id]", dataset: id },
		{ route: "/reset/[token]" },
		{ route: "/join/[id]" },
	]);
	expect(JSON.stringify(written().slice(1))).not.toContain(id);
	expect(JSON.stringify(written())).not.toContain("secret");
});

it("records an error once when Next.js prints it first", async () => {
	const next = {
		async onRequestError(error: Error) {
			console.error(error);
			await fail(error, "/", "/");
		},
	};
	await next.onRequestError(new Error("secret"));
	expect(written()).toMatchObject([{ event: "request_failed", route: "/" }]);
});

it("cleans errors that others print, and leaves text alone", () => {
	console.error("Couldn't do it for secret:", new Error("secret"));
	console.error("Plain text");
	expect(write).toHaveBeenCalledTimes(2);
	expect(JSON.parse(write.mock.calls[0]?.[0])).toMatchObject({
		event: "unexpected_error",
	});
	expect(write.mock.calls[0]?.[0]).not.toContain("secret");
	expect(write).toHaveBeenLastCalledWith("Plain text");
});
