declare const __BUILD__: string;

const EVERY = 10 * 60_000;

/** A screen can stay on for months, so it has to fetch new versions by itself. */
export function reloadOnUpdate(): () => void {
	const timer = setInterval(async () => {
		try {
			const response = await fetch(`${import.meta.env.BASE_URL}version.txt`, {
				cache: "no-store",
			});
			if (!response.ok) return;
			const latest = (await response.text()).trim();
			if (/^\w+$/.test(latest) && latest !== __BUILD__) location.reload();
		} catch {
			// Offline. The dashboard keeps showing, so try again later.
		}
	}, EVERY);
	return () => clearInterval(timer);
}
