import { getMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { refreshAfter } from "@/lib/refresh";

/** The latest data for the editor, which asks for it every few seconds. */
export async function GET(request: Request) {
	const member = await getMember();
	if (!member) return new Response("Sign in first.", { status: 401 });
	refreshAfter();
	const ids = new URL(request.url).searchParams.getAll("id").slice(0, 100);
	return Response.json(await core().datasets.values(member.orgId, ids));
}
