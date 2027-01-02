import type { WidgetData } from "@status-board/schema";
import ICAL from "ical.js";
import { UserError } from "../errors.ts";

type Events = Extract<WidgetData, { kind: "events" }>["events"];

const MAX_EVENTS = 200;
/** A daily event from years ago still has to be stepped through to reach today. */
const MAX_STEPS = 20_000;

const pad = (n: number) => String(n).padStart(2, "0");

function toIso(time: ICAL.Time): string {
	return time.isDate
		? `${time.year}-${pad(time.month)}-${pad(time.day)}T00:00:00Z`
		: time.toJSDate().toISOString();
}

/** Reads the events of the coming days, with repeating ones written out. */
export function readCalendar(
	text: string,
	days: number,
	now = Date.now(),
): WidgetData {
	let root: ICAL.Component;
	try {
		root = new ICAL.Component(ICAL.parse(text));
	} catch (cause) {
		throw new UserError("That address doesn't lead to a calendar.", { cause });
	}
	if (root.name !== "vcalendar") {
		throw new UserError("That address doesn't lead to a calendar.");
	}
	for (const zone of root.getAllSubcomponents("vtimezone")) {
		ICAL.TimezoneService.register(zone);
	}

	const DAY = 86_400_000;
	// A day early, because an all-day event starts sooner in other time zones.
	const from = now - DAY;
	const until = now + days * DAY;
	const events: Events = [];
	const add = (title: string, start: ICAL.Time, end: ICAL.Time | null) => {
		const startsAt = Date.parse(toIso(start));
		const endsAt = end ? Date.parse(toIso(end)) : startsAt;
		if (endsAt < from || startsAt > until) return;
		events.push({
			title: title || "Untitled",
			start: toIso(start),
			...(end && { end: toIso(end) }),
			allDay: start.isDate,
		});
	};

	const all = root
		.getAllSubcomponents("vevent")
		.map((c) => new ICAL.Event(c))
		.filter((e) => e.startDate);
	const masters = new Map<string, ICAL.Event>();
	for (const event of all) {
		if (!event.isRecurrenceException()) masters.set(event.uid, event);
	}
	for (const event of all) {
		if (!event.isRecurrenceException()) continue;
		const master = masters.get(event.uid);
		// A moved occurrence replaces the one in the series.
		if (master) master.relateException(event);
		else if (!cancelled(event)) {
			add(event.summary, event.startDate, event.endDate);
		}
	}
	for (const event of masters.values()) {
		if (cancelled(event)) continue;
		if (!event.isRecurring()) {
			add(event.summary, event.startDate, event.endDate);
			continue;
		}
		const occurrences = event.iterator();
		for (let step = 0; step < MAX_STEPS; step++) {
			const next = occurrences.next();
			if (!next || Date.parse(toIso(next)) > until) break;
			const { item, startDate, endDate } = event.getOccurrenceDetails(next);
			if (!cancelled(item)) add(item.summary, startDate, endDate);
		}
	}
	events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
	return { kind: "events", events: events.slice(0, MAX_EVENTS) };
}

const cancelled = (event: ICAL.Event) =>
	event.component.getFirstPropertyValue("status") === "CANCELLED";
