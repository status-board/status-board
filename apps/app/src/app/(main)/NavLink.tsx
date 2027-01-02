"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({
	href,
	children,
}: {
	href: string;
	children: string;
}) {
	const path = usePathname();
	const page = href.split("#")[0] ?? "";
	const here = page === "/" ? path === "/" : path.startsWith(page);
	return (
		<Link
			href={href}
			aria-current={here ? "page" : undefined}
			className="border-transparent border-b-2 py-1 hover:border-line aria-[current]:border-brand aria-[current]:font-semibold"
		>
			{children}
		</Link>
	);
}
