const formatters = new Map<number, Intl.NumberFormat>();

function withDigits(value: number, digits: number): string {
	let formatter = formatters.get(digits);
	if (!formatter) {
		formatter = new Intl.NumberFormat("en-US", {
			maximumFractionDigits: digits,
		});
		formatters.set(digits, formatter);
	}
	return formatter.format(value);
}

/** Two decimals, or enough to show a smaller value as more than zero. */
export function formatNumber(value: number): string {
	const size = Math.abs(value);
	if (size === 0 || size >= 0.01) return withDigits(value, 2);
	return size < 1e-6
		? Number(value.toPrecision(2)).toExponential()
		: withDigits(value, 1 - Math.floor(Math.log10(size)));
}

/**
 * Large axis values are shortened, such as 20K. The step between values decides
 * how many decimals it takes to tell them apart.
 */
export function formatTick(value: number, step: number): string {
	if (value === 0) return "0";
	const size = Math.abs(value);
	const [scale, suffix] =
		size >= 1e9
			? [1e9, "B"]
			: size >= 1e6
				? [1e6, "M"]
				: size >= 1e4
					? [1e3, "K"]
					: [1, ""];
	const digits = Math.max(0, Math.ceil(-Math.log10(step / scale) - 1e-9));
	if (scale === 1 && digits > 4) return value.toExponential();
	return withDigits(value / scale, Math.min(digits, 6)) + suffix;
}
