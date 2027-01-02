import { Button } from "@/components/ui";

export type SecretRow = { id: number; name: string; value: string };

type Props = {
	/** Null while the saved ones are kept. */
	rows: SecretRow[] | null;
	savedNames: string[];
	onChange: (rows: SecretRow[] | null) => void;
};

let next = 0;
export const emptyRow = (): SecretRow => ({ id: next++, name: "", value: "" });

/** Headers to send along, such as an API key. Saved ones can't be read back. */
export function SecretFields({ rows, savedNames, onChange }: Props) {
	if (rows === null) {
		return (
			<div>
				<p className="font-semibold text-[0.9375rem]">Headers</p>
				<p className="mt-1 text-muted">
					{`Saved: ${savedNames.join(", ")}. Their values can't be shown again.`}
				</p>
				<Button
					kind="quiet"
					className="px-0!"
					onClick={() => onChange([emptyRow()])}
				>
					Replace headers
				</Button>
			</div>
		);
	}
	const edit = (id: number, part: Partial<SecretRow>) =>
		onChange(rows.map((r) => (r.id === id ? { ...r, ...part } : r)));
	return (
		<fieldset>
			<legend className="font-semibold text-[0.9375rem]">Headers</legend>
			<p className="mt-1 mb-2 text-muted text-sm">
				Only if the address asks for a key. They are stored encrypted.
			</p>
			{rows.map((row) => (
				<div key={row.id} className="mb-2 flex items-center gap-2">
					<input
						className="field"
						aria-label="Header name"
						placeholder="Authorization"
						autoComplete="off"
						value={row.name}
						onChange={(e) => edit(row.id, { name: e.target.value })}
					/>
					<input
						className="field"
						aria-label="Header value"
						placeholder="Bearer …"
						type="password"
						autoComplete="off"
						value={row.value}
						onChange={(e) => edit(row.id, { value: e.target.value })}
					/>
					<Button
						kind="quiet"
						className="px-1!"
						aria-label={`Remove header ${row.name}`}
						onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
					>
						Remove
					</Button>
				</div>
			))}
			<Button
				kind="quiet"
				className="px-0!"
				onClick={() => onChange([...rows, emptyRow()])}
			>
				Add a header
			</Button>
			{savedNames.length > 0 && (
				<Button kind="quiet" onClick={() => onChange(null)}>
					Keep the saved ones
				</Button>
			)}
		</fieldset>
	);
}
