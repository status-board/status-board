import icon from "@status-board/brand/icon.svg";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import Image from "next/image";
import type { ReactNode } from "react";
import { REPO } from "@/lib/site";
import { source } from "@/lib/source";

export default function Layout({ children }: { children: ReactNode }) {
	return (
		<DocsLayout
			tree={source.getPageTree()}
			githubUrl={REPO}
			nav={{
				title: (
					<>
						<Image src={icon} alt="" width={26} height={26} unoptimized />
						<span className="font-semibold text-base">Status Board docs</span>
					</>
				),
			}}
		>
			{children}
		</DocsLayout>
	);
}
