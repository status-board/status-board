const plain = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatNumber(value: number): string {
	return plain.format(value);
}

/** Large axis values are shortened, such as 20K. */
export function formatTick(value: number): string {
	const size = Math.abs(value);
	if (size >= 1e9) return `${plain.format(value / 1e9)}B`;
	if (size >= 1e6) return `${plain.format(value / 1e6)}M`;
	if (size >= 1e4) return `${plain.format(value / 1e3)}K`;
	return plain.format(value);
}
