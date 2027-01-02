import { type ComponentProps, useEffect, useId, useState } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange"> & {
	value: string;
	/** Returns what's wrong, or undefined if it's fine. */
	check: (value: string) => string | undefined;
	onChange: (value: string) => void;
};

/** Passes a value on only while it's valid, and says why when it isn't. */
export function CheckedInput({ value, check, onChange, ...props }: Props) {
	const [text, setText] = useState(value);
	const problemId = useId();
	// Undo changes the value from outside.
	useEffect(() => setText(value), [value]);
	const problem = check(text);
	return (
		<>
			<input
				{...props}
				className="field"
				value={text}
				aria-invalid={problem !== undefined}
				aria-describedby={problem ? problemId : undefined}
				onChange={(e) => {
					setText(e.target.value);
					if (check(e.target.value) === undefined) onChange(e.target.value);
				}}
				onBlur={() => problem && setText(value)}
			/>
			{problem && (
				<span id={problemId} className="mt-1 block text-alert text-sm">
					{problem}
				</span>
			)}
		</>
	);
}
