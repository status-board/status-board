import "server-only";
import { z } from "zod";

const flag = z
	.enum(["true", "false"])
	.default("false")
	.transform((v) => v === "true");

const environment = z.object({
	DATABASE_URL: z.string().min(1),
	STATUS_BOARD_SECRET: z.string().min(32),
	STATUS_BOARD_URL: z.url().default("http://localhost:3002"),
	STATUS_BOARD_ALLOW_PRIVATE_NETWORK: flag,
	STATUS_BOARD_OPEN_SIGN_UP: flag,
	CLERK_SECRET_KEY: z.string().optional(),
	NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().optional(),
	VERCEL: z.string().optional(),
});

function read() {
	const parsed = environment.safeParse(process.env);
	if (!parsed.success) {
		const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
		throw new Error(`These settings are missing or wrong: ${names}`);
	}
	const env = parsed.data;
	if (!env.CLERK_SECRET_KEY !== !env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
		throw new Error("Clerk needs both of its keys, or neither.");
	}
	if (env.VERCEL && !env.CLERK_SECRET_KEY) {
		throw new Error("On Vercel, people sign in with Clerk. Add its keys.");
	}
	return {
		databaseUrl: env.DATABASE_URL,
		secret: env.STATUS_BOARD_SECRET,
		url: new URL(env.STATUS_BOARD_URL).origin,
		allowPrivateNetwork: env.STATUS_BOARD_ALLOW_PRIVATE_NETWORK,
		openSignUp: env.STATUS_BOARD_OPEN_SIGN_UP,
		/** People sign in with Clerk, as on the hosted version, not with our own accounts. */
		hosted: !!env.CLERK_SECRET_KEY,
		/** Nothing runs here between requests, and a deploy updates the database. */
		serverless: !!env.VERCEL,
	};
}

let cached: ReturnType<typeof read> | undefined;

/** Read on first use, because building the app needs no settings. */
export function settings() {
	cached ??= read();
	return cached;
}
