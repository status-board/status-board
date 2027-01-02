import { useEffect, useState } from "react";

const MINUTE = 60_000;

/** The time, updated as each minute begins. */
export function useNow(): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		// Timers can run a little early, which would show the old minute.
		const wait = MINUTE - (now % MINUTE) + 50;
		const timer = setTimeout(() => setNow(Date.now()), wait);
		return () => clearTimeout(timer);
	}, [now]);
	return now;
}
