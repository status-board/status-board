import type { WidgetData } from "@status-board/schema";

type Event = Extract<WidgetData, { kind: "events" }>["events"][number];

export type AgendaRow =
	| { type: "day"; label: string }
	| { type: "event"; time: string; title: string };

/** A day in the screen's own time zone. All-day events name a date, not a moment. */
const dayOf = (time: string | number, allDay = false) => {
	if (allDay) return String(time).slice(0, 10);
	const d = new Date(time);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const atNoon = (day: string) => new Date(`${day}T12:00:00`);

function dayLabel(day: string, now: number): string {
	const today = dayOf(now);
	if (day === today) return "Today";
	const next = atNoon(today);
	next.setDate(next.getDate() + 1);
	if (day === dayOf(next.getTime())) return "Tomorrow";
	return atNoon(day).toLocaleDateString(undefined, {
		weekday: "long",
		day: "numeric",
		month: "long",
	});
}

/** Events that haven't finished, under a heading for each day. */
export function agenda(events: Event[], now: number): AgendaRow[] {
	const today = dayOf(now);
	const upcoming = events
		.filter((e) => {
			if (!e.allDay) return Date.parse(e.end ?? e.start) >= now;
			// The end of an all-day event is the morning after.
			return e.end ? dayOf(e.end, true) > today : dayOf(e.start, true) >= today;
		})
		.map((e) => {
			const day = dayOf(e.start, e.allDay);
			const ongoing = day < today;
			return { ...e, ongoing, day: ongoing ? today : day };
		})
		.sort(
			(a, b) =>
				a.day.localeCompare(b.day) ||
				Number(b.allDay) - Number(a.allDay) ||
				Date.parse(a.start) - Date.parse(b.start),
		);
	const rows: AgendaRow[] = [];
	let current: string | undefined;
	for (const e of upcoming) {
		if (e.day !== current) {
			rows.push({ type: "day", label: dayLabel(e.day, now) });
			current = e.day;
		}
		const time = e.allDay
			? "All day"
			: e.ongoing
				? "Now"
				: new Date(e.start).toLocaleTimeString(undefined, {
						hour: "2-digit",
						minute: "2-digit",
					});
		rows.push({ type: "event", time, title: e.title });
	}
	return rows;
}
