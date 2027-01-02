import icon from "@status-board/brand/icon.svg";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions";
import { requireMember } from "@/lib/auth";
import { NavLink } from "./NavLink";

export default async function MainLayout({
	children,
}: {
	children: ReactNode;
}) {
	const member = await requireMember();
	return (
		<div className="mx-auto max-w-6xl px-5 pb-20">
			<header className="flex flex-wrap items-center gap-x-7 gap-y-2 py-5">
				<Link href="/" aria-label="Status Board home">
					<Image src={icon} alt="" width={32} height={32} unoptimized />
				</Link>
				<nav className="flex gap-6">
					<NavLink href="/">Dashboards</NavLink>
					<NavLink href="/data">Data</NavLink>
					<NavLink href="/screens">Screens</NavLink>
					<NavLink href="/people">People</NavLink>
				</nav>
				<form action={signOut} className="ml-auto flex items-center gap-4">
					<span className="hidden text-muted sm:inline">{member.name}</span>
					<button type="submit" className="hover:underline">
						Sign out
					</button>
				</form>
			</header>
			<main className="pt-6">{children}</main>
		</div>
	);
}
