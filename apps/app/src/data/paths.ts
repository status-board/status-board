/** What a path field needs: one value, a list, or something inside each row. */
export type Wanted = "value" | "rows" | "inRow";

/**
 * Turns a click on a value in the reply into the path for a field, or null if
 * that value can't be used there. `clicked` is the full path to the value.
 */
export function pathFor(
	reply: unknown,
	clicked: string[],
	wanted: Wanted,
	rows: string,
): string | null {
	if (wanted === "value") return clicked.join(".");
	if (wanted === "rows") {
		// A click anywhere inside a list means the list.
		for (let length = clicked.length; length >= 0; length--) {
			const path = clicked.slice(0, length);
			let value = reply;
			for (const key of path) {
				value = (value as Record<string, unknown> | null)?.[key];
			}
			if (Array.isArray(value)) return path.join(".");
		}
		return null;
	}
	const list = rows.split(".").filter(Boolean);
	const inside =
		clicked.length > list.length + 1 && list.every((k, i) => clicked[i] === k);
	return inside ? clicked.slice(list.length + 1).join(".") : null;
}
