/** A problem that the person using the app can fix. Its message is shown to them. */
export class UserError extends Error {
	override name = "UserError";
	readonly forUser = true;
}

/** Someone else saved first. */
export class ConflictError extends UserError {
	override name = "ConflictError";
	readonly conflict = true;
	constructor() {
		super("Someone else changed this dashboard. Reload to see their version.");
	}
}

// `instanceof` isn't enough outside this package: the app is built in several
// parts, and each part has a copy of these classes.
export const isUserError = (error: unknown): error is UserError =>
	error instanceof Error && "forUser" in error;

export const isConflict = (error: unknown): error is ConflictError =>
	error instanceof Error && "conflict" in error;
