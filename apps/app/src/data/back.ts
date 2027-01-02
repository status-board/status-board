type Query = Record<string, string | string[] | undefined>;

/** The widget that someone was setting up when they went to connect data. */
export function backTo({ board, widget }: Query) {
	return typeof board === "string" &&
		typeof widget === "string" &&
		/^[\w-]+$/.test(board) &&
		/^[\w-]+$/.test(widget)
		? { board, widget }
		: null;
}
