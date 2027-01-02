import {
	type Dashboard,
	PRESET_NAMES,
	type PresetName,
	palette,
	type Theme,
	themeProblems,
} from "@status-board/schema";
import { Field } from "@/components/ui";
import { CheckedInput } from "./CheckedInput";
import { smallestGrid } from "./edit";

const PRESETS: Record<PresetName, string> = {
	night: "Night",
	black: "Black",
	blueprint: "Blueprint",
	day: "Day",
	paper: "Paper",
};

const COLORS = {
	page: "Background",
	surface: "Widgets",
	text: "Text",
	accent: "First chart color",
} as const;

const CORNERS = { square: "Square", soft: "Soft", round: "Round" } as const;

type Props = {
	board: Dashboard;
	onChange: (board: Dashboard, group?: string) => void;
};

export function BoardSettings({ board, onChange }: Props) {
	const { theme, grid } = board;
	const setTheme = (change: Partial<Theme>, group?: string) =>
		onChange({ ...board, theme: { ...theme, ...change } }, group);
	return (
		<div className="flex flex-col gap-7">
			<Field label="Name">
				<CheckedInput
					value={board.name}
					maxLength={80}
					check={(v) => (v.trim() ? undefined : "Give the dashboard a name")}
					onChange={(name) => onChange({ ...board, name }, "name")}
				/>
			</Field>
			<label className="-mt-3 flex items-center gap-2">
				<input
					type="checkbox"
					className="size-4"
					checked={board.showName}
					onChange={(e) => onChange({ ...board, showName: e.target.checked })}
				/>
				Show the name on the screen
			</label>

			<ThemePicker theme={theme} onChange={setTheme} />

			<fieldset>
				<legend className="mb-2 font-semibold">Grid</legend>
				<div className="flex gap-4">
					{(["columns", "rows"] as const).map((side) => (
						<label key={side} className="flex-1">
							<span className="mb-1 block text-muted text-sm">
								{side === "columns" ? "Columns" : "Rows"}
							</span>
							<select
								className="field"
								value={grid[side]}
								onChange={(e) =>
									onChange({
										...board,
										grid: { ...grid, [side]: Number(e.target.value) },
									})
								}
							>
								{Array.from({ length: 12 }, (_, i) => i + 1)
									.filter((n) => n >= smallestGrid(board)[side])
									.concat(grid[side] > 12 ? [grid[side]] : [])
									.map((n) => (
										<option key={n}>{n}</option>
									))}
							</select>
						</label>
					))}
				</div>
				<p className="mt-2 text-muted text-sm">
					More columns and rows make the widgets smaller. To remove some, first
					move the widgets out of them.
				</p>
			</fieldset>
		</div>
	);
}

function ThemePicker({
	theme,
	onChange,
}: {
	theme: Theme;
	onChange: (change: Partial<Theme>, group?: string) => void;
}) {
	const colors = palette(theme);
	const current = { ...colors, accent: colors.series[0] };
	const problems = themeProblems(theme);
	return (
		<fieldset>
			<legend className="mb-2 font-semibold">Theme</legend>
			<div className="grid grid-cols-3 gap-3">
				{PRESET_NAMES.map((name) => {
					const p = palette({ preset: name, colors: {}, corners: "soft" });
					return (
						<label key={name} className="group text-sm">
							<input
								type="radio"
								name="preset"
								className="peer sr-only"
								checked={theme.preset === name}
								onChange={() => onChange({ preset: name, colors: {} })}
							/>
							<svg
								viewBox="0 0 96 54"
								aria-hidden="true"
								className="w-full rounded-sm outline-2 outline-transparent outline-offset-2 peer-checked:outline-brand peer-focus-visible:outline-ink"
							>
								<rect width="96" height="54" fill={p.page} />
								<rect
									x="6"
									y="8"
									width="52"
									height="38"
									rx="2"
									fill={p.surface}
								/>
								<rect
									x="62"
									y="8"
									width="28"
									height="38"
									rx="2"
									fill={p.surface}
								/>
								<path
									d="M12 38L22 27L32 31L42 19L52 22"
									fill="none"
									stroke={p.series[0]}
									strokeWidth="2.5"
								/>
								<rect x="67" y="16" width="18" height="6" fill={p.text} />
								<rect x="67" y="27" width="12" height="3" fill={p.textMuted} />
							</svg>
							<span className="mt-1.5 block peer-checked:font-semibold">
								{PRESETS[name]}
							</span>
						</label>
					);
				})}
			</div>

			<div className="mt-5 flex flex-col gap-2">
				{(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((key) => (
					<label key={key} className="flex items-center gap-3">
						<input
							type="color"
							className="h-8 w-11 rounded border border-line bg-field p-0.5"
							value={current[key]}
							onChange={(e) =>
								onChange(
									{ colors: { ...theme.colors, [key]: e.target.value } },
									`color ${key}`,
								)
							}
						/>
						{COLORS[key]}
					</label>
				))}
				{Object.keys(theme.colors).length > 0 && (
					<button
						type="button"
						className="self-start text-brand hover:underline"
						onClick={() => onChange({ colors: {} })}
					>
						{`Back to the colors of ${PRESETS[theme.preset]}`}
					</button>
				)}
			</div>
			{problems.map((problem) => (
				<p key={problem} className="mt-2 text-alert text-sm">
					{problem}
				</p>
			))}

			<div className="mt-5">
				<span className="mb-2 block text-muted text-sm">Corners</span>
				<div className="flex gap-5">
					{(Object.keys(CORNERS) as (keyof typeof CORNERS)[]).map((key) => (
						<label key={key} className="flex items-center gap-2">
							<input
								type="radio"
								name="corners"
								checked={theme.corners === key}
								onChange={() => onChange({ corners: key })}
							/>
							{CORNERS[key]}
						</label>
					))}
				</div>
			</div>
		</fieldset>
	);
}
