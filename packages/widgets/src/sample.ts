import { dashboard, type WidgetData, widgetData } from "@status-board/schema";
import { useEffect, useMemo, useState } from "react";

/** Made-up data for trying the widgets on real screens. */
export const sampleDashboard = dashboard.parse({
	formatVersion: 1,
	name: "Engineering (sample data)",
	grid: { columns: 3, rows: 2 },
	widgets: [
		{
			id: "prs",
			type: "number",
			title: "Open pull requests",
			datasetId: "prs",
			position: { x: 0, y: 0, w: 1, h: 1 },
		},
		{
			id: "latency",
			type: "chart",
			title: "API response time (ms)",
			datasetId: "latency",
			position: { x: 1, y: 0, w: 2, h: 1 },
		},
		{
			id: "deploys",
			type: "chart",
			style: "bar",
			title: "Deploys this week",
			datasetId: "deploys",
			position: { x: 0, y: 1, w: 2, h: 1 },
		},
		{
			id: "services",
			type: "table",
			title: "Requests by service",
			datasetId: "services",
			position: { x: 2, y: 1, w: 1, h: 1 },
		},
	],
});

const wave = (n: number, period: number) =>
	(Math.sin((n / period) * 2 * Math.PI) + 1) / 2;

/** The same step always gives the same data, so screenshots can be compared. */
export function sampleData(step: number): Record<string, WidgetData> {
	const minutes = Array.from({ length: 60 }, (_, i) => step + i);
	const clock = (m: number) =>
		`${String(9 + (Math.floor(m / 60) % 12)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
	const raw = {
		prs: {
			kind: "number",
			value: 14 + Math.round(6 * wave(step, 30)),
			previous: 12,
		},
		latency: {
			kind: "series",
			series: [
				{
					name: "Response time",
					points: minutes.map((m) => ({
						x: clock(m),
						// One missing reading in every 45 shows how a gap looks.
						y:
							m % 45 === 20
								? null
								: Math.round(120 + 60 * wave(m, 24) + 30 * wave(m, 7)),
					})),
				},
			],
		},
		deploys: {
			kind: "series",
			series: [
				{ name: "Production", base: 4 },
				{ name: "Staging", base: 9 },
			].map(({ name, base }) => ({
				name,
				points: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((x, i) => ({
					x,
					y: base + Math.round(6 * wave(step + i * 3 + base, 20)),
				})),
			})),
		},
		services: {
			kind: "table",
			columns: ["Service", "Requests"],
			rows: ["api", "worker", "web", "docs", "auth", "billing"].map(
				(name, i) => [name, 18_250 - i * 2_700 + (step % 60) * (6 - i)],
			),
		},
	};
	return Object.fromEntries(
		Object.entries(raw).map(([id, value]) => [id, widgetData.parse(value)]),
	);
}

type Options = {
	/** Holds the data still, for comparing screens. */
	step?: number | undefined;
	/** Milliseconds between updates. Lower it to test a day's updates sooner. */
	every?: number | undefined;
};

export function useSampleData({ step: frozen, every = 1000 }: Options) {
	const [step, setStep] = useState(frozen ?? 0);
	useEffect(() => {
		if (frozen !== undefined) return;
		const timer = setInterval(() => setStep((s) => s + 1), every);
		return () => clearInterval(timer);
	}, [frozen, every]);
	return useMemo(() => sampleData(step), [step]);
}
