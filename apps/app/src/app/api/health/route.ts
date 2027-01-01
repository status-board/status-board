import { core } from "@/lib/core";

export const dynamic = "force-dynamic";

export async function GET() {
	try {
		await core().pool.query("SELECT 1");
		return Response.json({ ok: true });
	} catch {
		return Response.json({ ok: false }, { status: 503 });
	}
}
