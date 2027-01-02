import type { Instrumentation } from "next";

const inProduction =
	process.env.NEXT_RUNTIME === "nodejs" &&
	process.env.NODE_ENV === "production";

export async function register() {
	if (inProduction) (await import("./lib/errors")).tidyErrors();
	// On Vercel a deploy updates the database, and requests refresh the data.
	if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;
	const { start } = await import("./lib/start");
	await start();
}

export const onRequestError: Instrumentation.onRequestError = async (
	...args
) => {
	// In development Next.js shows errors in its own way.
	if (inProduction) (await import("./lib/errors")).requestFailed(...args);
};
