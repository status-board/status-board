import { type RefObject, useLayoutEffect, useRef, useState } from "react";

/** The width of an element, kept up to date. Zero until it's on the page. */
export function useWidth(): [RefObject<HTMLDivElement | null>, number] {
	const ref = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(0);
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const observer = new ResizeObserver(([entry]) =>
			setWidth(Math.round(entry?.contentRect.width ?? 0)),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return [ref, width];
}
