/** A problem that the person using the app can fix. Its message is shown to them. */
export class UserError extends Error {
	override name = "UserError";
}
