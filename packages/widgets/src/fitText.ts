/** Letters in Exo average about this much of the font size. */
const LETTER = 0.54;
const LINE = 1.3;

/** Counts lines the way a screen wraps them: at spaces, and at line breaks. */
export function countLines(text: string, perLine: number): number {
	let lines = 0;
	for (const paragraph of text.split("\n")) {
		lines++;
		let used = 0;
		for (const word of paragraph.split(" ")) {
			const needed = used === 0 ? word.length : used + 1 + word.length;
			if (needed <= perLine) {
				used = needed;
				continue;
			}
			if (used > 0) lines++;
			// A word longer than a line is broken across several.
			lines += Math.max(0, Math.ceil(word.length / perLine) - 1);
			used = word.length % perLine || Math.min(word.length, perLine);
		}
	}
	return lines;
}

/** The largest text, on a 1920 x 1080 screen, that fits the box. */
export function fitText(text: string, width: number, height: number) {
	for (let size = 120; size > 26; size -= 4) {
		const perLine = Math.floor(width / (size * LETTER));
		if (perLine < 1) continue;
		const lines = countLines(text, perLine);
		if (lines * size * LINE <= height) {
			return { size, lineHeight: size * LINE, lines };
		}
	}
	const size = 26;
	const lineHeight = size * LINE;
	return {
		size,
		lineHeight,
		lines: Math.max(1, Math.floor(height / lineHeight)),
	};
}
