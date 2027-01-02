import {
	createCipheriv,
	createDecipheriv,
	createHash,
	hkdfSync,
	randomBytes,
	randomInt,
} from "node:crypto";

const VERSION = "v1";

/**
 * Encrypts secrets at rest. `owner` is the dataset they belong to, so that a
 * value copied onto another dataset can't be read.
 */
export function createVault(secret: string) {
	if (secret.length < 32) {
		throw new Error("STATUS_BOARD_SECRET needs at least 32 characters");
	}
	const key = Buffer.from(
		hkdfSync("sha256", secret, "", "status-board dataset secrets", 32),
	);
	return {
		seal(value: unknown, owner: string): string {
			const iv = randomBytes(12);
			const cipher = createCipheriv("aes-256-gcm", key, iv);
			cipher.setAAD(Buffer.from(owner));
			const body = Buffer.concat([
				cipher.update(JSON.stringify(value), "utf8"),
				cipher.final(),
			]);
			return [VERSION, iv, cipher.getAuthTag(), body]
				.map((p) => (typeof p === "string" ? p : p.toString("base64url")))
				.join(".");
		},
		open(sealed: string, owner: string): unknown {
			const [version, iv, tag, body] = sealed.split(".");
			if (version !== VERSION || !iv || !tag || body === undefined) {
				throw new Error("Unknown secret format");
			}
			const decipher = createDecipheriv(
				"aes-256-gcm",
				key,
				Buffer.from(iv, "base64url"),
				{ authTagLength: 16 },
			);
			decipher.setAAD(Buffer.from(owner));
			decipher.setAuthTag(Buffer.from(tag, "base64url"));
			return JSON.parse(
				Buffer.concat([
					decipher.update(Buffer.from(body, "base64url")),
					decipher.final(),
				]).toString("utf8"),
			);
		},
	};
}

export type Vault = ReturnType<typeof createVault>;

/** Tokens are long and random, so a fast hash is enough to store them. */
export const hashToken = (token: string) =>
	createHash("sha256").update(token).digest("base64url");

export const newToken = () => randomBytes(32).toString("base64url");

/** Leaves out letters and digits that look alike from across a room. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const newCode = () =>
	Array.from(
		{ length: 6 },
		() => CODE_LETTERS[randomInt(CODE_LETTERS.length)],
	).join("");
