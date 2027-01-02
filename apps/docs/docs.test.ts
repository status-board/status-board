import { execFile } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";
import { widgetData } from "@status-board/schema";
import { getTableOfContents } from "fumadocs-core/content/toc";
import { describe, expect, it } from "vitest";

const KINDS = widgetData.options.map((o) => o.shape.kind.value);

const pages = globSync("content/**/*.mdx", { cwd: import.meta.dirname }).map(
	(file) => ({
		file,
		url: `/${file.replace(/^content\/|(\/?index)?\.mdx$/g, "")}`,
		text: readFileSync(`${import.meta.dirname}/${file}`, "utf8"),
	}),
);

/** What people can copy from the docs and run to send data. */
const commands = pages.flatMap(({ file, text }) =>
	[...text.matchAll(/^```bash\n(.*?)^```$/gms)]
		.map(([, code = ""]) => code)
		.filter((code) => code.includes("/api/push"))
		.map((code, i) => ({ name: `${file}, example ${i + 1}`, code })),
);

/** Runs a command as it is in the docs, and returns what the server gets. */
async function send(command: string) {
	let got = { path: "", method: "", authorization: "", body: "" };
	const server = createServer(async (request, response) => {
		got = {
			path: request.url ?? "",
			method: request.method ?? "",
			authorization: request.headers.authorization ?? "",
			body: Buffer.concat(await request.toArray()).toString("utf8"),
		};
		response.end();
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	const { port } = server.address() as AddressInfo;
	const here = command.replace(
		/http:\/\/[^/\s]+\/api/,
		`http://127.0.0.1:${port}/api`,
	);
	expect(here).not.toBe(command);
	try {
		await promisify(execFile)("sh", ["-c", here]);
	} finally {
		server.close();
	}
	return got;
}

/** The kinds of data that the server would take this body for. */
const kindsOf = (body: object) =>
	KINDS.filter((kind) => widgetData.safeParse({ kind, ...body }).success);

describe("push examples", () => {
	it.each(commands)("$name works", async ({ code }) => {
		const { path, method, authorization, body } = await send(code);
		expect({ path, method, authorization }).toEqual({
			path: "/api/push",
			method: "POST",
			authorization: "Bearer YOUR_TOKEN",
		});
		const sent = JSON.parse(body);
		const [kind] = kindsOf(sent);
		expect(kind).toBeDefined();
		// The format leaves out fields it doesn't know, such as misspelled ones.
		expect(widgetData.parse({ kind, ...sent })).toMatchObject(sent);
	});

	it("has one for every kind of data", async () => {
		const bodies = await Promise.all(
			commands.map(async ({ code }) => JSON.parse((await send(code)).body)),
		);
		expect(new Set(bodies.flatMap(kindsOf))).toEqual(new Set(KINDS));
	});
});

describe("links", () => {
	const targets = new Set(
		pages.flatMap(({ url, text }) => [
			url,
			...getTableOfContents(text).map((heading) => url + heading.url),
		]),
	);

	it.each(pages)("in $file lead somewhere", ({ url, text }) => {
		const links = [
			...text.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)|href="([^"]+)"/g),
		]
			.map(([, markdown, attribute]) => markdown ?? attribute ?? "")
			.map((to) => (to.startsWith("#") ? url + to : to));
		expect(
			links.filter((to) => !to.startsWith("https://") && !targets.has(to)),
		).toEqual([]);
	});
});
