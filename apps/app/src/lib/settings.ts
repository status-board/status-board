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
});

function read() {
	const parsed = environment.safeParse(process.env);
	if (!parsed.success) {
		const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
		throw new Error(`These settings are missing or wrong: ${names}`);
	}
	const env = parsed.data;
	return {
		databaseUrl: env.DATABASE_URL,
		secret: env.STATUS_BOARD_SECRET,
		url: new URL(env.STATUS_BOARD_URL).origin,
		allowPrivateNetwork: env.STATUS_BOARD_ALLOW_PRIVATE_NETWORK,
		openSignUp: env.STATUS_BOARD_OPEN_SIGN_UP,
	};
}

let cached: ReturnType<typeof read> | undefined;

/** Read on first use, because building the app needs no settings. */
export function settings() {
	cached ??= read();
	return cached;
}
