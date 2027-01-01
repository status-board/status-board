import { getMember } from "@/lib/auth";
import { Spike } from "./spike";
export default async function P() {
	const m = await getMember();
	return (
		<>
			<p>{JSON.stringify(m)}</p>
			<Spike />
		</>
	);
}
