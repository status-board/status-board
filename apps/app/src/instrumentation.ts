export async function register() {
	// On Vercel a deploy updates the database, and requests refresh the data.
	if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;
	const { start } = await import("./lib/start");
	await start();
}
