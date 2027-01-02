import type { View } from "@status-board/screen/connection";
import { isAllowed } from "./address.ts";

/** Asks for images over HTTPS when plain HTTP isn't allowed for their address. */
export function secureImages(view: View): View {
	if (view.screen?.state !== "showing") return view;
	const { dashboard } = view.screen;
	const widgets = dashboard.widgets.map((widget) =>
		widget.type === "image" && widget.url && !isAllowed(widget.url)
			? { ...widget, url: widget.url.replace(/^http:/i, "https:") }
			: widget,
	);
	return {
		...view,
		screen: { ...view.screen, dashboard: { ...dashboard, widgets } },
	};
}
