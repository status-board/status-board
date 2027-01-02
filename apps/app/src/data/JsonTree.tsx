type Props = {
	value: unknown;
	onPick: (path: string[]) => void;
	path?: string[];
	name?: string;
};

const MAX_CHILDREN = 30;

/** A JSON reply in which every value can be clicked. */
export function JsonTree({ value, onPick, path = [], name }: Props) {
	const label = name !== undefined && (
		<span className="text-muted">{name}: </span>
	);
	if (typeof value !== "object" || value === null) {
		const text = JSON.stringify(value) ?? "nothing";
		return (
			<button
				type="button"
				onClick={() => onPick(path)}
				className="block max-w-full truncate rounded px-1! text-left hover:bg-brand hover:text-on-brand [&:hover_span]:text-on-brand"
			>
				{label}
				{text.length > 80 ? `${text.slice(0, 80)}…` : text}
			</button>
		);
	}
	const entries = Object.entries(value);
	const list = Array.isArray(value);
	// Of a list only the first row is open, because the others look the same.
	const inList = name !== undefined && /^\d+$/.test(name);
	return (
		<details open={inList ? name === "0" : path.length < 4}>
			<summary className="cursor-pointer rounded px-1!">
				{label}
				<span className="text-muted">
					{list ? `list of ${entries.length}` : "group"}
				</span>
			</summary>
			<div className="ml-2 border-line border-l pl-3">
				{entries.slice(0, MAX_CHILDREN).map(([key, child]) => (
					<JsonTree
						key={key}
						name={key}
						value={child}
						path={[...path, key]}
						onPick={onPick}
					/>
				))}
				{entries.length > MAX_CHILDREN && (
					<p className="px-1! text-muted">
						{`${entries.length - MAX_CHILDREN} more`}
					</p>
				)}
			</div>
		</details>
	);
}
