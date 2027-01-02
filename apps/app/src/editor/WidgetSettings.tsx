import {
	DATA_KIND,
	type DataKind,
	datasetOf,
	type Widget,
} from "@status-board/schema";
import Link from "next/link";
import { useId } from "react";
import { Button, buttonClass, Field } from "@/components/ui";
import { CheckedInput } from "./CheckedInput";
import { KINDS, WIDGETS } from "./names";

export type DatasetChoice = { id: string; name: string; kind: DataKind };

type Props = {
	widget: Widget;
	problem: string | undefined;
	datasets: DatasetChoice[];
	dashboardId: string;
	onChange: (change: Partial<Widget>, group?: string) => void;
	onRemove: () => void;
};

const webAddress = (value: string) => {
	if (!value) return undefined;
	return /^https?:\/\/./.test(value) && URL.canParse(value)
		? undefined
		: "Enter an address that starts with http:// or https://";
};

export function WidgetSettings(props: Props) {
	const { widget, problem, datasets, dashboardId, onChange, onRemove } = props;
	const kind = DATA_KIND[widget.type];
	const choices = datasets.filter((d) => d.kind === kind);
	const chosen = datasetOf(widget);
	return (
		<div className="flex flex-col gap-6">
			<h2 className="font-semibold text-xl">{WIDGETS[widget.type].name}</h2>
			{problem && <p className="-mt-3 text-alert">{problem}</p>}

			{kind && (
				<div className="flex flex-col items-start gap-3">
					{choices.length > 0 && (
						<div className="w-full">
							<Field label="Data">
								<select
									className="field"
									value={chosen ?? ""}
									onChange={(e) =>
										onChange({
											datasetId: e.target.value || undefined,
										} as Partial<Widget>)
									}
								>
									<option value="">Choose data</option>
									{choices.map((d) => (
										<option key={d.id} value={d.id}>
											{d.name}
										</option>
									))}
								</select>
							</Field>
						</div>
					)}
					{choices.length === 0 && (
						<p className="text-muted leading-relaxed">
							{`There is no data for this widget yet. It shows ${KINDS[kind].toLowerCase()}.`}
						</p>
					)}
					<Link
						href={`/data/new?kind=${kind}&board=${dashboardId}&widget=${widget.id}`}
						className={buttonClass(choices.length === 0 ? "primary" : "plain")}
					>
						Connect new data
					</Link>
				</div>
			)}

			<Field label="Title" hint="Leave empty for none">
				<input
					className="field"
					value={widget.title ?? ""}
					maxLength={120}
					onChange={(e) =>
						onChange(
							{ title: e.target.value || undefined },
							`title ${widget.id}`,
						)
					}
				/>
			</Field>

			<Options widget={widget} onChange={onChange} />

			<Button kind="danger" className="self-start px-0!" onClick={onRemove}>
				Remove widget
			</Button>
		</div>
	);
}

function Choice<T extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: T;
	options: Record<T, string>;
	onChange: (value: T) => void;
}) {
	const name = useId();
	return (
		<fieldset>
			<legend className="mb-1 font-semibold text-[0.9375rem]">{label}</legend>
			<div className="flex flex-wrap gap-x-5 gap-y-1">
				{(Object.keys(options) as T[]).map((option) => (
					<label key={option} className="flex items-center gap-2">
						<input
							type="radio"
							name={name}
							checked={value === option}
							onChange={() => onChange(option)}
						/>
						{options[option]}
					</label>
				))}
			</div>
		</fieldset>
	);
}

function Options({ widget, onChange }: Pick<Props, "widget" | "onChange">) {
	switch (widget.type) {
		case "chart":
			return (
				<Choice
					label="Draw as"
					value={widget.style}
					options={{ line: "Lines", bar: "Bars" }}
					onChange={(style) => onChange({ style })}
				/>
			);
		case "image":
			return (
				<>
					<Field
						label="Address of the image"
						hint="Each screen loads it directly, so it has to be reachable from there"
					>
						<CheckedInput
							type="url"
							placeholder="https://"
							value={widget.url ?? ""}
							check={webAddress}
							onChange={(url) =>
								onChange({ url: url || undefined }, `url ${widget.id}`)
							}
						/>
					</Field>
					<Choice
						label="Size"
						value={widget.fit}
						options={{ contain: "Show all of it", cover: "Fill the widget" }}
						onChange={(fit) => onChange({ fit })}
					/>
				</>
			);
		case "text":
			return (
				<>
					<Field label="Text" hint="Shorter text is drawn larger">
						<textarea
							className="field min-h-28"
							value={widget.text}
							maxLength={2000}
							onChange={(e) =>
								onChange({ text: e.target.value }, `text ${widget.id}`)
							}
						/>
					</Field>
					<Field label="Who said it" hint="Leave empty for none">
						<input
							className="field"
							value={widget.attribution ?? ""}
							maxLength={120}
							onChange={(e) =>
								onChange(
									{ attribution: e.target.value || undefined },
									`attribution ${widget.id}`,
								)
							}
						/>
					</Field>
				</>
			);
		case "clock":
			return (
				<>
					<Field label="Time zone">
						<select
							className="field"
							value={widget.timeZone ?? ""}
							onChange={(e) =>
								onChange({ timeZone: e.target.value || undefined })
							}
						>
							<option value="">The screen's own</option>
							{Intl.supportedValuesOf("timeZone").map((zone) => (
								<option key={zone} value={zone}>
									{zone.replaceAll("_", " ")}
								</option>
							))}
						</select>
					</Field>
					<Choice
						label="Hours"
						value={widget.hours}
						options={{ 24: "24-hour", 12: "12-hour" }}
						onChange={(hours) => onChange({ hours })}
					/>
					<label className="flex items-center gap-2">
						<input
							type="checkbox"
							className="size-4"
							checked={widget.showDate}
							onChange={(e) => onChange({ showDate: e.target.checked })}
						/>
						Show the date
					</label>
				</>
			);
		default:
			return null;
	}
}
