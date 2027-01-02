import type { SourceType } from "@status-board/schema";

export const SOURCES: Record<SourceType, { name: string; about: string }> = {
	json: {
		name: "JSON address",
		about: "We fetch an address and you point at the parts to show",
	},
	uptime: { name: "Site checks", about: "We check whether your sites answer" },
	calendar: {
		name: "Calendar link",
		about: "Google, Outlook or any other iCal address",
	},
	github: {
		name: "GitHub",
		about: "Open pull requests, open issues or workflow results",
	},
	push: { name: "Sent to us", about: "A script or service sends the data" },
	fixed: { name: "Typed in", about: "You write or paste the data yourself" },
};

/** Which sources can give a kind of data. */
export const SOURCES_FOR = {
	number: ["json", "github", "push", "fixed"],
	series: ["json", "push", "fixed"],
	table: ["json", "push", "fixed"],
	status: ["uptime", "json", "github", "push", "fixed"],
	events: ["calendar", "push"],
} as const satisfies Record<string, readonly SourceType[]>;

export function refreshName(seconds: number): string {
	if (seconds < 60) return `Every ${seconds} seconds`;
	if (seconds === 60) return "Every minute";
	if (seconds < 3600) return `Every ${seconds / 60} minutes`;
	return seconds === 3600 ? "Every hour" : `Every ${seconds / 3600} hours`;
}
