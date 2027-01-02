import { auth } from "@/lib/auth/better-auth";
import { settings } from "@/lib/settings";

/**
 * All that the sign-in and password forms need. Everything else goes through our own code,
 * because the sign-in library would also let people manage teams from here.
 */
const OPEN = [
	"/api/auth/sign-in/email",
	"/api/auth/sign-up/email",
	"/api/auth/reset-password",
];

export function POST(request: Request) {
	return !settings().hosted && OPEN.includes(new URL(request.url).pathname)
		? auth().handler(request)
		: new Response(null, { status: 404 });
}
