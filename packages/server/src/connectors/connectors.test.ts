import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import type { JsonMapping, WidgetData } from "@status-board/schema";
import { afterAll, describe, expect, it } from "vitest";
import { readCalendar } from "./calendar.ts";
import { createHttp, type Http, isPublicAddress } from "./http.ts";
import { fetchData } from "./index.ts";
import { pick, readJson, toState } from "./json.ts";

const closers: (() => unknown)[] = [];
afterAll(() => Promise.all(closers.map((close) => close())));

async function serve(handler: RequestListener) {
	const server = createServer(handler);
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	closers.push(() => server.close());
	return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const open = createHttp({ allowPrivateNetwork: true });
const strict = createHttp({ allowPrivateNetwork: false });
closers.push(open.close, strict.close);

/** Stands in for a service, and remembers what it was asked. */
function fake(replies: Record<string, unknown>) {
	const calls: { url: string; headers: Record<string, string> }[] = [];
	const http: Http = async (url, { headers = {} } = {}) => {
		calls.push({ url, headers });
		const found = Object.entries(replies).find(([part]) => url.includes(part));
		return {
			status: found ? 200 : 404,
			text: JSON.stringify(found?.[1]),
			milliseconds: 1,
		};
	};
	return { http, calls };
}

describe("addresses", () => {
	it.each([
		"127.0.0.1",
		"10.1.2.3",
		"172.31.0.1",
		"192.168.1.1",
		"169.254.169.254",
		"0.0.0.0",
		"100.64.0.1",
		"::1",
		"::ffff:10.0.0.1",
		"fd00::1",
		"fe80::1",
		"64:ff9b::a00:1",
		"2002:a00:1::",
		"not an address",
	])("treats %s as private", (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});

	it.each(["1.1.1.1", "172.32.0.1", "2606:4700:4700::1111"])(
		"treats %s as public",
		(address) => {
			expect(isPublicAddress(address)).toBe(true);
		},
	);

	it("never contacts a private address, by number or by name", async () => {
		let contacted = 0;
		const base = await serve((_, res) => {
			contacted++;
			res.end();
		});
		for (const url of [
			base,
			base.replace("127.0.0.1", "localhost"),
			base.replace("127.0.0.1", "2130706433"),
			base.replace("127.0.0.1", "[::ffff:127.0.0.1]"),
		]) {
			await expect(strict(url)).rejects.toThrow("private network");
		}
		expect(contacted).toBe(0);
	});

	it("never contacts cloud credentials, even with private networks on", async () => {
		await expect(open("http://169.254.169.254/latest")).rejects.toThrow(
			"isn't allowed",
		);
	});
});

describe("http", () => {
	it("follows a redirect, but keeps the secrets to the first site", async () => {
		const seen: (string | string[] | undefined)[] = [];
		const other = await serve((req, res) => {
			seen.push(req.headers["x-key"]);
			res.end("done");
		});
		const first = await serve((req, res) => {
			seen.push(req.headers["x-key"]);
			const to = req.url === "/" ? "/again" : other;
			res.writeHead(302, { location: to }).end();
		});
		const reply = await open(first, { headers: { "x-key": "secret" } });
		expect(reply.text).toBe("done");
		expect(seen).toEqual(["secret", "secret", undefined]);
	});

	it("gives up on endless redirects and very large replies", async () => {
		const loop = await serve((_, res) =>
			res.writeHead(302, { location: "/" }).end(),
		);
		await expect(open(loop)).rejects.toThrow("too many times");
		const large = await serve((_, res) => res.end("x".repeat(3_000_000)));
		await expect(open(large)).rejects.toThrow("larger than 2 MB");
	});

	it("says what went wrong in plain words", async () => {
		await expect(open("http://127.0.0.1:1")).rejects.toThrow(
			"The site refused the connection.",
		);
		await expect(open("http://nothing.invalid")).rejects.toThrow(
			"There is no site at that address.",
		);
	});
});

describe("json", () => {
	const reply = {
		open: "42",
		last: 40,
		days: [
			{ day: "Mon", ok: 3, bad: 1 },
			{ day: "Tue", ok: 5, bad: null },
		],
		services: [
			{ name: "API", state: "Partial outage", note: "EU" },
			{ name: "Web", state: "operational" },
		],
	};

	it("follows paths into lists, but not into built-in properties", () => {
		expect(pick(reply, "days.1.ok")).toBe(5);
		expect(pick(reply, "constructor.name")).toBeUndefined();
		expect(pick(7, "")).toBe(7);
	});

	it.each<[JsonMapping, WidgetData]>([
		[
			{ kind: "number", value: "open", previous: "last", unit: "%" },
			{ kind: "number", value: 42, previous: 40, unit: "%" },
		],
		[
			{
				kind: "series",
				rows: "days",
				x: "day",
				lines: [{ name: "Bad", y: "bad" }],
			},
			{
				kind: "series",
				series: [
					{
						name: "Bad",
						points: [
							{ x: "Mon", y: 1 },
							{ x: "Tue", y: null },
						],
					},
				],
			},
		],
		[
			{
				kind: "table",
				rows: "days",
				columns: [
					{ name: "Day", value: "day" },
					{ name: "Bad", value: "bad" },
				],
			},
			{
				kind: "table",
				columns: ["Day", "Bad"],
				rows: [
					["Mon", 1],
					["Tue", null],
				],
			},
		],
		[
			{
				kind: "status",
				rows: "services",
				name: "name",
				state: "state",
				detail: "note",
			},
			{
				kind: "status",
				items: [
					{ name: "API", state: "down", detail: "EU" },
					{ name: "Web", state: "ok" },
				],
			},
		],
	])("reads $kind data", (mapping, data) => {
		expect(readJson(reply, mapping)).toEqual(data);
	});

	it.each<[JsonMapping, string]>([
		[{ kind: "number", value: "nope" }, 'There is nothing at "nope".'],
		[{ kind: "number", value: "days" }, 'We expected a number at "days".'],
		[
			{ kind: "table", rows: "open", columns: [{ name: "A", value: "a" }] },
			'We expected a list at "open".',
		],
		[
			{
				kind: "series",
				rows: "days",
				x: "day",
				lines: [{ name: "A", y: "typo" }],
			},
			'No row has a number at "typo".',
		],
	])("explains a wrong path", (mapping, message) => {
		expect(() => readJson(reply, mapping)).toThrow(message);
	});

	it("doesn't read an empty value as zero", () => {
		for (const open of ["", " ", null, [], true]) {
			expect(() =>
				readJson({ open }, { kind: "number", value: "open" }),
			).toThrow("expected a number");
		}
	});

	it.each([
		[true, "ok"],
		["All Systems Operational", "ok"],
		["major_outage", "down"],
		["Degraded performance", "warning"],
		["not ok", "unknown"],
		["purple", "unknown"],
		[undefined, "unknown"],
	])("reads the state %j as %s", (value, state) => {
		expect(toState(value)).toBe(state);
	});

	it("sends the secret headers and explains errors", async () => {
		const { http, calls } = fake({ "/ok": { value: 1 } });
		const source = {
			type: "json",
			url: "https://example.com/ok",
			mapping: { kind: "number", value: "value" },
		} as const;
		await fetchData(source, { "X-Key": "abc" }, http);
		expect(calls[0]?.headers).toEqual({ "X-Key": "abc" });
		await expect(
			fetchData({ ...source, url: "https://example.com/no" }, {}, http),
		).rejects.toThrow("404");
	});
});

describe("calendar", () => {
	const wrap = (...lines: string[]) =>
		["BEGIN:VCALENDAR", "VERSION:2.0", ...lines, "END:VCALENDAR"].join("\r\n");
	const event = (...lines: string[]) => [
		"BEGIN:VEVENT",
		...lines,
		"END:VEVENT",
	];
	const now = Date.parse("2027-03-11T12:00:00Z");
	const starts = (data: WidgetData) =>
		data.kind === "events"
			? data.events.map((e) => `${e.start} ${e.title}`)
			: [];

	const newYork = [
		"BEGIN:VTIMEZONE",
		"TZID:America/New_York",
		"BEGIN:DAYLIGHT",
		"TZOFFSETFROM:-0500",
		"TZOFFSETTO:-0400",
		"DTSTART:20070311T020000",
		"RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
		"END:DAYLIGHT",
		"BEGIN:STANDARD",
		"TZOFFSETFROM:-0400",
		"TZOFFSETTO:-0500",
		"DTSTART:20071104T020000",
		"RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
		"END:STANDARD",
		"END:VTIMEZONE",
	];

	it("keeps a repeating meeting at the same local time when the clocks change", () => {
		const text = wrap(
			...newYork,
			...event(
				"UID:1",
				"SUMMARY:Standup",
				"DTSTART;TZID=America/New_York:20260105T093000",
				"DTEND;TZID=America/New_York:20260105T100000",
				"RRULE:FREQ=WEEKLY;BYDAY=FR,MO",
				"EXDATE;TZID=America/New_York:20270319T093000",
			),
		);
		// The clocks go forward on 14 March. The 19th was called off.
		expect(starts(readCalendar(text, 10, now))).toEqual([
			"2027-03-12T14:30:00.000Z Standup",
			"2027-03-15T13:30:00.000Z Standup",
		]);
	});

	it("uses the new time of a moved occurrence and drops cancelled ones", () => {
		const series = ["UID:2", "SUMMARY:Review", "DTSTART:20270310T100000Z"];
		const text = wrap(
			...event(...series, "DTEND:20270310T110000Z", "RRULE:FREQ=DAILY;COUNT=5"),
			...event(
				"UID:2",
				"SUMMARY:Review (moved)",
				"RECURRENCE-ID:20270312T100000Z",
				"DTSTART:20270312T150000Z",
				"DTEND:20270312T160000Z",
			),
			...event(
				"UID:2",
				"SUMMARY:Review",
				"STATUS:CANCELLED",
				"RECURRENCE-ID:20270313T100000Z",
				"DTSTART:20270313T100000Z",
				"DTEND:20270313T110000Z",
			),
		);
		expect(starts(readCalendar(text, 7, now))).toEqual([
			"2027-03-11T10:00:00.000Z Review",
			"2027-03-12T15:00:00.000Z Review (moved)",
			"2027-03-14T10:00:00.000Z Review",
		]);
	});

	it("keeps the date of an all-day event", () => {
		const text = wrap(
			...event("UID:3", "SUMMARY:Holiday", "DTSTART;VALUE=DATE:20270312"),
		);
		expect(readCalendar(text, 7, now)).toMatchObject({
			events: [{ start: "2027-03-12T00:00:00Z", allDay: true }],
		});
	});

	it("rejects a page that isn't a calendar", () => {
		expect(() => readCalendar("<html></html>", 7)).toThrow(
			"doesn't lead to a calendar",
		);
	});
});

it("checks sites, and tries again before calling one down", async () => {
	let tries = 0;
	const base = await serve((req, res) => {
		if (req.url === "/flaky" && ++tries === 1) return req.socket.destroy();
		res.writeHead(req.url === "/broken" ? 503 : 200).end();
	});
	const data = await fetchData(
		{
			type: "uptime",
			sites: ["flaky", "broken"].map((name) => ({
				name,
				url: `${base}/${name}`,
			})),
		},
		{},
		open,
	);
	expect(data).toMatchObject({
		items: [
			{ name: "flaky", state: "ok" },
			{ name: "broken", state: "down", detail: "Error 503" },
		],
	});
});

describe("github", () => {
	it("counts open pull requests with the token", async () => {
		const { http, calls } = fake({ "/search/issues": { total_count: 7 } });
		expect(
			await fetchData(
				{ type: "github", repo: "a/b", show: "pull-requests" },
				{ token: "t" },
				http,
			),
		).toEqual({ kind: "number", value: 7 });
		expect(calls[0]?.headers.authorization).toBe("Bearer t");
	});

	it("shows the last finished run of each workflow", async () => {
		const run = (
			workflow_id: number,
			name: string,
			conclusion: string | null,
		) => ({
			workflow_id,
			name,
			conclusion,
			status: conclusion ? "completed" : "in_progress",
		});
		const { http } = fake({
			"/actions/runs?branch=trunk": {
				workflow_runs: [
					run(1, "CI", null),
					run(2, "Deploy", "failure"),
					run(1, "CI", "success"),
					run(2, "Deploy", "success"),
				],
			},
			"/repos/a/b": { default_branch: "trunk" },
		});
		expect(
			await fetchData(
				{ type: "github", repo: "a/b", show: "checks" },
				{},
				http,
			),
		).toEqual({
			kind: "status",
			items: [
				{ name: "Deploy", state: "down", detail: "failure" },
				{ name: "CI", state: "ok", detail: "Running" },
			],
		});
	});

	it("only asks for older runs when the newest don't reach back far enough", async () => {
		const run = (workflow_id: number, name: string) => ({
			workflow_id,
			name,
			status: "completed",
			conclusion: "success",
		});
		const source = { type: "github", repo: "a/b", show: "checks" } as const;
		const older = { workflow_runs: [run(1, "CI"), run(2, "Nightly")] };
		const busy = fake({
			"&page=1": { workflow_runs: Array(50).fill(run(1, "CI")) },
			"&page=2": older,
			"/repos/a/b": { default_branch: "main" },
		});
		expect(await fetchData(source, {}, busy.http)).toMatchObject({
			items: [{ name: "CI" }, { name: "Nightly" }],
		});
		const quiet = fake({
			"&page=1": older,
			"/repos/a/b": { default_branch: "main" },
		});
		await fetchData(source, {}, quiet.http);
		expect(quiet.calls).toHaveLength(2);
	});
});
