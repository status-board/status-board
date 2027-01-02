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

/** Asked too often. */
export class TooManyError extends UserError {
	override name = "TooManyError";
	/** Seconds to wait. */
	readonly retryAfter: number;
	constructor(message: string, retryAfter: number) {
		super(message);
		this.retryAfter = retryAfter;
	}
}

// `instanceof` isn't enough outside this package: the app is built in several
// parts, and each part has a copy of these classes.
export const isUserError = (error: unknown): error is UserError =>
	error instanceof Error && "forUser" in error;

export const isConflict = (error: unknown): error is ConflictError =>
	error instanceof Error && "conflict" in error;

export const isTooMany = (error: unknown): error is TooManyError =>
	error instanceof Error && "retryAfter" in error;
