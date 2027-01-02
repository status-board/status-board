export type History<T> = { past: T[]; now: T; future: T[]; group?: string };

const LIMIT = 100;

export const begin = <T>(now: T): History<T> => ({ past: [], now, future: [] });

/**
 * Records a change. Changes in a row with the same `group`, such as the letters
 * of a title or the steps of a drag, are undone together.
 */
export function change<T>(h: History<T>, now: T, group?: string): History<T> {
	if (now === h.now) return h;
	const joins = group !== undefined && group === h.group;
	return {
		past: joins ? h.past : [...h.past, h.now].slice(-LIMIT),
		now,
		future: [],
		...(group !== undefined && { group }),
	};
}

export function undo<T>({ past, now, future }: History<T>): History<T> {
	const last = past.at(-1);
	return last === undefined
		? { past, now, future }
		: { past: past.slice(0, -1), now: last, future: [now, ...future] };
}

export function redo<T>({ past, now, future }: History<T>): History<T> {
	const [next, ...rest] = future;
	return next === undefined
		? { past, now, future }
		: { past: [...past, now], now: next, future: rest };
}
