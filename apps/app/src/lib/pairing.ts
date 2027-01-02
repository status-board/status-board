type Query = Record<string, string | string[] | undefined>;

/**
 * The code in the address that someone opened, or nothing if it can't be one.
 * Anybody can make such an address, so it only ever fills in a form.
 */
export function codeIn({ code }: Query): string {
	if (typeof code !== "string") return "";
	const clean = code.toUpperCase().replace(/[\s-]/g, "");
	return /^[A-Z0-9]{6}$/.test(clean) ? clean : "";
}
