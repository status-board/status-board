/** How many rows fit, leaving room to say how many don't. */
export function visibleRows(total: number, fit: number): number {
	return total <= fit ? total : Math.max(0, fit - 1);
}
