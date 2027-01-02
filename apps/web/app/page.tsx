import logo from "@status-board/brand/logo.svg";
import Image from "next/image";
import type { ReactNode } from "react";
import addScreenDark from "../pictures/add-screen-dark.png";
import addScreenLight from "../pictures/add-screen-light.png";
import code from "../pictures/code.png";
import dataDark from "../pictures/data-dark.png";
import dataLight from "../pictures/data-light.png";
import editorDark from "../pictures/editor-dark.png";
import editorLight from "../pictures/editor-light.png";
import frontDesk from "../pictures/front-desk.png";
import shop from "../pictures/shop.png";
import { APP, OLD_VERSION, REPO, SELF_HOST } from "./links";
import { AppPicture, ThemedTv, Tv } from "./pictures";

const WIDGETS = [
	["Number", "One big figure, with the change since last time"],
	["Chart", "Lines or bars"],
	["Table", "Rows and columns"],
	["Status", "What's up and what's down"],
	["Calendar", "Upcoming events"],
	["Clock", "Time and date"],
	["Text", "A message or quote"],
	["Image", "A picture from the web"],
] as const;

const SOURCES = [
	["A JSON address", "We fetch it, and you click the parts to show."],
	["Site checks", "We check whether your sites answer, and how fast."],
	["A calendar link", "Google, Outlook or any other iCal address."],
	["GitHub", "Open pull requests, open issues or workflow results."],
	["Your own script", "It sends new data to us with one web request."],
	["Typed in", "Write the data yourself, or paste it from a spreadsheet."],
] as const;

const SIDE_BY_SIDE = "(min-width: 80rem) 37rem, (min-width: 48rem) 48vw, 100vw";

export default function Page() {
	return (
		<div className="mx-auto max-w-7xl px-5 sm:px-8">
			<header className="flex flex-wrap items-center gap-x-8 gap-y-1 py-6 text-base">
				<Image
					src={logo}
					alt="Status Board"
					unoptimized
					loading="eager"
					className="mr-auto h-9 w-auto dark:brightness-0 dark:invert"
				/>
				<nav aria-label="Main" className="flex flex-wrap gap-x-7">
					{/* On a phone this is the next thing on the page. */}
					<span className="max-sm:hidden">
						<HeaderLink href="#how-it-works">How it works</HeaderLink>
					</span>
					<HeaderLink href="#two-ways">Two ways to use it</HeaderLink>
					<HeaderLink href={REPO}>GitHub</HeaderLink>
					<HeaderLink href={`${APP}/sign-in`}>Sign in</HeaderLink>
				</nav>
			</header>

			<main>
				<section className="grid items-end gap-x-14 gap-y-8 pt-8 pb-12 sm:pt-14 lg:grid-cols-[7fr_5fr]">
					<h1 className="text-balance font-semibold text-[clamp(2.5rem,5.6vw,4.75rem)] leading-[1.05] tracking-tight">
						Dashboards for the screens on your wall
					</h1>
					<div>
						<p className="max-w-xl text-pretty">
							Put numbers, charts and lists on a grid in your browser, then
							publish. Any screen with a web browser shows them and keeps them
							up to date.
						</p>
						<div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3">
							<StartButton />
							<a href={SELF_HOST} className="text-link">
								Run your own server
							</a>
						</div>
						<p className="mt-4 text-base text-muted">
							It's a beta, and free for now.
						</p>
					</div>
				</section>

				<ThemedTv alt="A TV with a dashboard for an engineering team, made with sample data. It shows open pull requests, response times, whether four sites are up, deploys, a clock and a message." />

				<section id="how-it-works" className="pt-28 sm:pt-40">
					<h2 className="heading">From your browser to the wall</h2>
					<div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_2fr]">
						<ol className="flex flex-col gap-9">
							<Step number={1} title="Build it">
								Add a widget, drag it where you want it and pull its corner to
								size it. The editor can show the dashboard as small as it looks
								from 3 or 6 meters away.
							</Step>
							<Step number={2} title="Publish it">
								Your changes stay in a draft until you press Publish. Screens
								change within a few seconds.
							</Step>
						</ol>
						<AppPicture
							light={editorLight}
							dark={editorDark}
							alt="The editor. A dashboard for a shop is drawn as on a TV, with a chart selected. Its settings are on the right, the widgets to add are below, and the Publish button is at the top."
							sizes="(min-width: 80rem) 49rem, (min-width: 64rem) 62vw, 100vw"
						/>
					</div>
					<div className="mt-16 grid items-center gap-x-14 gap-y-10 md:grid-cols-2 lg:grid-cols-[1fr_1.25fr_0.75fr]">
						<ol start={3} className="md:col-span-2 lg:col-span-1">
							<Step number={3} title="Pair a screen">
								Open{" "}
								<strong className="font-semibold text-ink">
									app.status-board.io/screen
								</strong>{" "}
								in the screen's web browser. It shows a code. Type the code
								under Screens, choose a dashboard, and the screen shows it.
							</Step>
						</ol>
						<Tv>
							<Image
								src={code}
								alt="A TV that isn't paired yet. It shows a code of six letters and numbers, and says to type it under Screens."
								sizes="(min-width: 80rem) 31rem, (min-width: 48rem) 48vw, 100vw"
							/>
						</Tv>
						<AppPicture
							light={addScreenLight}
							dark={addScreenDark}
							alt="The form that adds a screen, with the same code, a name for the screen and the dashboard to show."
							sizes="(min-width: 80rem) 19rem, (min-width: 64rem) 25vw, (min-width: 48rem) 48vw, 100vw"
						/>
					</div>
				</section>

				<section className="pt-28 sm:pt-40">
					<h2 className="heading">What you can put on a screen</h2>
					<div className="mt-10 grid gap-x-8 gap-y-8 md:grid-cols-2">
						<Tv>
							<Image
								src={shop}
								alt="A light dashboard for a shop, made with sample data. It shows orders a day as bars, the number of open orders and a table of best sellers."
								sizes={SIDE_BY_SIDE}
							/>
						</Tv>
						<Tv>
							<Image
								src={frontDesk}
								alt="A cream dashboard for a front desk, made with sample data. It shows a logo, a clock, a message for visitors and the meetings of the next days."
								sizes={SIDE_BY_SIDE}
							/>
						</Tv>
					</div>
					<dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-7 lg:grid-cols-4">
						{WIDGETS.map(([name, about]) => (
							<div key={name}>
								<dt className="font-semibold">{name}</dt>
								<dd className="text-base text-muted">{about}</dd>
							</div>
						))}
					</dl>
				</section>

				<section className="pt-28 sm:pt-40">
					<h2 className="heading">Where the data comes from</h2>
					<div className="mt-10 grid items-start gap-x-14 gap-y-10 lg:grid-cols-[2fr_3fr]">
						<dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-1">
							{SOURCES.map(([name, about]) => (
								<div key={name}>
									<dt className="font-semibold">{name}</dt>
									<dd className="text-base text-muted">{about}</dd>
								</div>
							))}
						</dl>
						<div>
							<AppPicture
								light={dataLight}
								dark={dataDark}
								alt="Choosing a number. On the left is the reply of a sample shop, where the number of open orders was clicked. On the right the widget shows it: 37."
								sizes="(min-width: 80rem) 42rem, (min-width: 64rem) 57vw, 100vw"
							/>
							<p className="mt-5 max-w-xl text-base text-muted">
								You choose how often each address is read. Passwords and tokens
								for it are stored encrypted, and never go to a screen.
							</p>
						</div>
					</div>
				</section>

				<section id="two-ways" className="pt-28 sm:pt-40">
					<h2 className="heading">Use ours, or run your own</h2>
					<div className="mt-10 grid rounded-lg bg-panel md:grid-cols-[3fr_2fr]">
						<div className="p-7 sm:p-12">
							<h3 className="font-semibold text-2xl">The hosted beta</h3>
							<p className="mt-3 max-w-lg text-muted">
								Make an account, invite your team and pair your first screen.
								There's nothing to install. It's free for now, and we haven't
								decided on pricing. It's a beta, so things will change, and some
								will break.
							</p>
							<div className="mt-7">
								<StartButton />
							</div>
						</div>
						<div className="border-line border-t p-7 sm:p-12 md:border-t-0 md:border-l">
							<h3 className="font-semibold text-2xl">Your own server</h3>
							<p className="mt-3 text-muted">
								The same app, started with Docker Compose. Your data stays with
								you. The code is on GitHub under the MIT license.
							</p>
							<p className="mt-7 flex min-h-12 items-center">
								<a href={SELF_HOST} className="text-link">
									Read how to set it up
								</a>
							</p>
						</div>
					</div>
				</section>

				<section className="pt-28 pb-28 sm:pt-40 sm:pb-40">
					<h2 className="heading">Good to know first</h2>
					<dl className="mt-10 grid gap-x-14 gap-y-10 md:grid-cols-2">
						<Answer question="Which screens work?">
							TVs, computers and tablets with a web browser. Browsers as old as
							Chromium 85 work, which is what Samsung's 2022 TVs have. We
							haven't tried many real TVs yet, so open the screen page on yours
							before you plan around it.
						</Answer>
						<Answer question="Is there an app for my TV?">
							Not yet. We're building apps for Apple TV and Android TV. Until
							then use the TV's web browser, or a small computer plugged into
							the TV.
						</Answer>
						<Answer question="What if the connection drops?">
							The screen keeps showing the last dashboard and says since when it
							has had no connection. It carries on by itself once it's back.
						</Answer>
						<Answer question="Did you come from npm?">
							The Node.js framework called status-board is the old version. It's
							no longer maintained, and its dashboards don't work here. You can
							still{" "}
							<a href={OLD_VERSION} className="text-link">
								find the old version
							</a>{" "}
							on GitHub.
						</Answer>
					</dl>
				</section>
			</main>

			<footer className="flex flex-wrap items-center gap-x-8 gap-y-1 border-line border-t py-8 text-base text-muted">
				<p className="mr-auto">Status Board is open source, under MIT.</p>
				<HeaderLink href={REPO}>GitHub</HeaderLink>
				<HeaderLink href={`${REPO}/issues`}>Report a problem</HeaderLink>
				<HeaderLink href={OLD_VERSION}>The old version</HeaderLink>
			</footer>
		</div>
	);
}

function StartButton() {
	return (
		<a
			href={APP}
			className="inline-flex min-h-12 items-center rounded bg-brand px-6 font-semibold text-on-brand hover:opacity-90"
		>
			Start the free beta
		</a>
	);
}

function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a
			href={href}
			className="inline-flex min-h-11 items-center hover:text-brand hover:underline"
		>
			{children}
		</a>
	);
}

function Step({
	number,
	title,
	children,
}: {
	number: number;
	title: string;
	children: ReactNode;
}) {
	return (
		<li>
			<h3 className="font-semibold text-2xl">{`${number}. ${title}`}</h3>
			<p className="mt-2 max-w-lg text-muted">{children}</p>
		</li>
	);
}

function Answer({
	question,
	children,
}: {
	question: string;
	children: ReactNode;
}) {
	return (
		<div>
			<dt className="font-semibold text-xl">{question}</dt>
			<dd className="mt-2 max-w-xl text-muted">{children}</dd>
		</div>
	);
}
