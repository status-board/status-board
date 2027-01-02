import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { core } from "@/lib/core";
import { codeIn } from "@/lib/pairing";
import { settings } from "@/lib/settings";
import { Screens } from "./Screens";

export const metadata: Metadata = { title: "Screens" };

export default async function Page({ searchParams }: PageProps<"/screens">) {
	const query = await searchParams;
	const { orgId } = await requireMember();
	const [screens, dashboards, usage] = await Promise.all([
		core().screens.list(orgId),
		core().dashboards.list(orgId),
		core().limits.usage(orgId, "screens"),
	]);
	return (
		<Screens
			screens={screens}
			dashboards={dashboards.map(({ id, name }) => ({ id, name }))}
			usage={usage}
			address={`${settings().url}/screen`}
			code={"code" in query ? codeIn(query) : undefined}
		/>
	);
}
