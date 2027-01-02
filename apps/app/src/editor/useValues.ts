import type { WidgetData } from "@status-board/schema";
import { useEffect, useState } from "react";

export type Values = {
	data: Record<string, WidgetData>;
	stale: Record<string, string>;
};

const EVERY = 5000;
/** While something has no data yet, most likely because it was just connected. */
const SOON = 1000;

/** Keeps the data in the editor as live as it is on a screen. */
export function useValues(ids: string[]): Values {
	const [values, setValues] = useState<Values>({ data: {}, stale: {} });
	// The same ids in another list shouldn't start over.
	const key = ids.toSorted().join("&");
	useEffect(() => {
		if (!key) return;
		const ids = key.split("&");
		const query = ids.map((id) => `id=${encodeURIComponent(id)}`).join("&");
		const abort = new AbortController();
		let timer: ReturnType<typeof setTimeout>;
		const load = async () => {
			let wait = EVERY;
			try {
				if (!document.hidden) {
					const response = await fetch(`/api/values?${query}`, {
						signal: abort.signal,
					});
					if (response.ok) {
						const next: Values = await response.json();
						setValues(next);
						if (ids.some((id) => !(id in next.data))) wait = SOON;
					}
				}
			} catch {
				// Keeps the last values. Saving reports connection problems.
			}
			if (!abort.signal.aborted) timer = setTimeout(load, wait);
		};
		load();
		return () => {
			abort.abort();
			clearTimeout(timer);
		};
	}, [key]);
	return values;
}
