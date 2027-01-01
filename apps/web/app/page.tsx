import logo from "@status-board/brand/logo.svg";
import Image from "next/image";

const REPO = "https://github.com/status-board/status-board";

export default function Page() {
	return (
		<main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6 py-16">
			<Image
				src={logo}
				alt="Status Board"
				priority
				className="h-12 w-auto self-start"
			/>
			<h1 className="mt-14 text-balance font-semibold text-4xl leading-tight sm:text-5xl">
				Dashboards for the screens on your wall
			</h1>
			<p className="mt-6 max-w-xl text-lg text-muted leading-relaxed">
				Build a dashboard in your browser, publish it, and show it on your TVs.
				Use our hosted version or run it on your own server.
			</p>
			<p className="mt-4 max-w-xl text-lg text-muted leading-relaxed">
				We are rebuilding Status Board from scratch, and it isn't ready to use
				yet.
			</p>
			<p className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
				<a
					href={REPO}
					className="rounded-md bg-brand px-5 py-3 font-semibold text-white hover:bg-ink"
				>
					Follow the work on GitHub
				</a>
				<a
					href={`${REPO}/tree/legacy`}
					className="text-brand underline underline-offset-4 hover:text-ink"
				>
					Find the old version
				</a>
			</p>
		</main>
	);
}
