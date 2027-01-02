import { dashboard } from "@status-board/schema";
import { describe, expect, it, vi } from "vitest";
import { EXAMPLE, fromText, parseRows, TYPED_KINDS, toText } from "./data/csv";
import { pathFor } from "./data/paths";
import { addWidget, fitInGrid, place, smallestGrid } from "./editor/edit";
import { begin, change, redo, undo } from "./editor/history";
import { clientAddress } from "./lib/address";
import { codeIn } from "./lib/pairing";

const board = dashboard.parse({
	formatVersion: 1,
	name: "Team",
	grid: { columns: 4, rows: 2 },
	widgets: [
		{ id: "a", type: "clock", position: { x: 0, y: 0, w: 2, h: 1 } },
		{ id: "b", type: "clock", position: { x: 3, y: 0, w: 1, h: 2 } },
	],
});

describe("editing", () => {
	const positions = (b: typeof board | null) =>
		b?.widgets.map(({ position: { x, y, w, h } }) => [x, y, w, h]);

	it("moves a widget", () => {
		const moved = place(board, "a", { x: 1, y: 1, w: 2, h: 1 });
		expect(positions(moved)).toEqual([
			[1, 1, 2, 1],
			[3, 0, 1, 2],
		]);
		expect(place(board, "a", { x: 0, y: 0, w: 2, h: 1 })).toBe(board);
	});

	it("moves what is in the way to the closest free spot", () => {
		const moved = place(board, "a", { x: 2, y: 0, w: 2, h: 1 });
		expect(positions(moved)).toEqual([
			[2, 0, 2, 1],
			[1, 0, 1, 2],
		]);
	});

	it("makes what is in the way smaller if it has to", () => {
		const wider = place(board, "b", { x: 1, y: 0, w: 3, h: 2 });
		expect(positions(wider)).toEqual([
			[0, 0, 1, 1],
			[1, 0, 3, 2],
		]);
		expect(dashboard.safeParse(wider).success).toBe(true);
	});

	it("refuses when there is no room for the others", () => {
		expect(place(board, "b", { x: 0, y: 0, w: 4, h: 2 })).toBeNull();
	});

	it("keeps widgets inside the grid", () => {
		expect(fitInGrid({ x: -3, y: 9, w: 2, h: 1 }, board.grid)).toEqual({
			x: 0,
			y: 1,
			w: 2,
			h: 1,
		});
		expect(fitInGrid({ x: 0, y: 0, w: 9, h: 0 }, board.grid)).toMatchObject({
			w: 4,
			h: 1,
		});
	});

	it("adds widgets, smaller when there is less room, until nothing fits", () => {
		const one = addWidget(board, "chart", "c");
		expect(one?.widgets[2]?.position).toEqual({ x: 0, y: 1, w: 3, h: 1 });
		const two = one && addWidget(one, "number", "d");
		expect(two?.widgets[3]?.position).toEqual({ x: 2, y: 0, w: 1, h: 1 });
		expect(two && addWidget(two, "clock", "e")).toBeNull();
		expect(dashboard.safeParse(two).success).toBe(true);
	});

	it("gives a new widget an id on a page without HTTPS", () => {
		// What browsers leave out there.
		vi.stubGlobal("crypto", {
			getRandomValues: crypto.getRandomValues.bind(crypto),
		});
		const added = addWidget(board, "clock");
		vi.unstubAllGlobals();
		expect(added?.widgets.at(-1)?.id).toMatch(/^[0-9a-f]{32}$/);
	});

	it("knows how far the grid can shrink", () => {
		expect(smallestGrid(board)).toEqual({ columns: 4, rows: 2 });
		expect(smallestGrid({ ...board, widgets: [] })).toEqual({
			columns: 1,
			rows: 1,
		});
	});
});

describe("history", () => {
	it("undoes and redoes, with typing as one step", () => {
		let h = begin("");
		for (const text of ["T", "Te", "Team"]) h = change(h, text, "title");
		h = change(h, "Moved");
		h = undo(h);
		expect(h.now).toBe("Team");
		h = undo(h);
		expect(h.now).toBe("");
		expect(undo(h).now).toBe("");
		h = redo(redo(h));
		expect(h.now).toBe("Moved");
		expect(redo(h).now).toBe("Moved");
	});

	it("forgets what was undone after a new change", () => {
		const h = change(undo(change(begin(1), 2)), 3);
		expect(redo(h).now).toBe(3);
	});

	it("starts a new step after an undo, even in the same field", () => {
		let h = change(change(begin("a"), "ab", "t"), "abc", "t");
		h = change(undo(h), "ax", "t");
		expect(undo(h).now).toBe("a");
	});
});

describe("typed data", () => {
	it("reads quotes, tabs and empty lines", () => {
		expect(parseRows('a, "b, ""c"""\n\n1,2\r\n')).toEqual([
			["a", 'b, "c"'],
			["1", "2"],
		]);
		expect(parseRows("a\tb,c\n1\t2")).toEqual([
			["a", "b,c"],
			["1", "2"],
		]);
	});

	it.each(TYPED_KINDS)("gives the same %s back after saving", (kind) => {
		const data = fromText(kind, EXAMPLE[kind]);
		expect(fromText(kind, toText(data))).toEqual(data);
	});

	it("keeps missing numbers missing, and codes as text", () => {
		expect(fromText("series", "Day,A\nMon,\nTue,0")).toMatchObject({
			series: [{ points: [{ y: null }, { y: 0 }] }],
		});
		expect(fromText("table", "Code\n007\n7")).toMatchObject({
			rows: [["007"], [7]],
		});
	});

	it("says what is wrong", () => {
		expect(() => fromText("series", "Day,A\nMon,many")).toThrow(
			`"many" isn't a number`,
		);
		expect(() => fromText("status", "API, fine")).toThrow('After "API"');
		expect(() => fromText("number", "")).toThrow("Enter a number");
	});
});

describe("picking a path in a reply", () => {
	const reply = { data: { items: [{ name: "a", owner: { id: 1 } }] } };
	const clicked = ["data", "items", "0", "owner", "id"];

	it("finds the value, its list, or its place in the row", () => {
		expect(pathFor(reply, clicked, "value", "")).toBe("data.items.0.owner.id");
		expect(pathFor(reply, clicked, "rows", "")).toBe("data.items");
		expect(pathFor(reply, clicked, "inRow", "data.items")).toBe("owner.id");
	});

	it("refuses a value outside the list", () => {
		expect(pathFor(reply, ["data"], "inRow", "data.items")).toBeNull();
		expect(pathFor(reply, ["data"], "rows", "")).toBeNull();
	});

	it("works when the whole reply is the list", () => {
		expect(pathFor([{ a: 1 }], ["0", "a"], "rows", "")).toBe("");
		expect(pathFor([{ a: 1 }], ["0", "a"], "inRow", "")).toBe("a");
	});
});

describe("client address", () => {
	it.each([
		["203.0.113.7", "203.0.113.7"],
		["::ffff:203.0.113.7", "203.0.113.7"],
		// The first part is whatever the visitor sent.
		["1.1.1.1, 203.0.113.7", "203.0.113.7"],
		["2001:DB8:0:1:aaaa::1", "2001:db8:0:1::/64"],
		["2001:db8:0000:0001:1:2:3:4", "2001:db8:0:1::/64"],
		["2001:db8::1", "2001:db8:0:0::/64"],
		["::1", "0:0:0:0::/64"],
		["unknown", null],
		["", null],
	])("reads %j as %j", (header, expected) => {
		vi.stubEnv("FLY_APP_NAME", "");
		const headers = new Headers({ "x-forwarded-for": header });
		expect(clientAddress(headers)).toBe(expected);
		vi.unstubAllEnvs();
	});

	it("has a header of its own on Fly.io", () => {
		vi.stubEnv("FLY_APP_NAME", "my-status-board");
		const headers = new Headers({
			"x-forwarded-for": "203.0.113.7, 198.51.100.1",
			"fly-client-ip": "203.0.113.7",
		});
		expect(clientAddress(headers)).toBe("203.0.113.7");
		vi.unstubAllEnvs();
	});

	it("is unknown without the header", () => {
		expect(clientAddress(new Headers())).toBeNull();
	});
});

describe("the code in an address", () => {
	it("is read the way people write it", () => {
		for (const code of ["K7M4QX", "k7m4qx", "K7M-4QX", " k7m 4qx"]) {
			expect(codeIn({ code })).toBe("K7M4QX");
		}
	});

	it("is dropped when it can't be one", () => {
		for (const code of [
			undefined,
			"",
			"K7M4Q",
			"K7M4QXY",
			"//evil.example",
			"K7M4QX&next=https://evil.example",
			["K7M4QX", "K7M4QX"],
		]) {
			expect(codeIn({ code })).toBe("");
		}
	});
});
