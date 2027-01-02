// The pictures come from the built app. To take them again after it changes, see
// apps/app/scripts/pictures.ts.
import Image, { getImageProps, type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import black from "../pictures/engineering-black.png";
import blueprint from "../pictures/engineering-blueprint.png";
import day from "../pictures/engineering-day.png";
import night from "../pictures/engineering-night.png";
import paper from "../pictures/engineering-paper.png";

/** A screen on the wall. */
export function Tv({ children }: { children: ReactNode }) {
	return (
		<div className="rounded-md bg-bezel p-[0.6%] shadow-[0_0.6rem_1.75rem_rgb(0_0_0/0.28)]">
			<div className="aspect-video">{children}</div>
		</div>
	);
}

/** The app, in the light or dark colors that the visitor uses. */
export function AppPicture({
	light,
	dark,
	alt,
	sizes,
}: {
	light: StaticImageData;
	dark: StaticImageData;
	alt: string;
	sizes: string;
}) {
	const { props } = getImageProps({ src: light, alt, sizes });
	const { srcSet } = getImageProps({ src: dark, alt, sizes }).props;
	return (
		<picture>
			<source
				media="(prefers-color-scheme: dark)"
				srcSet={srcSet}
				sizes={sizes}
			/>
			<img
				{...props}
				alt={alt}
				className="h-auto w-full rounded-lg border border-line"
			/>
		</picture>
	);
}

/** Tailwind has to find the whole class names, so they are written out. */
const THEMES = [
	{
		name: "Night",
		picture: night,
		shown: "group-has-[input:not([value=Night]):checked]:hidden",
	},
	{
		name: "Black",
		picture: black,
		shown: "hidden group-has-[[value=Black]:checked]:block",
	},
	{
		name: "Blueprint",
		picture: blueprint,
		shown: "hidden group-has-[[value=Blueprint]:checked]:block",
	},
	{
		name: "Day",
		picture: day,
		shown: "hidden group-has-[[value=Day]:checked]:block",
	},
	{
		name: "Paper",
		picture: paper,
		shown: "hidden group-has-[[value=Paper]:checked]:block",
	},
];

/** One dashboard in each of the themes. It needs no JavaScript. */
export function ThemedTv({ alt }: { alt: string }) {
	return (
		<div className="group">
			<Tv>
				{THEMES.map(({ name, picture, shown }) => (
					<Image
						key={name}
						src={picture}
						alt={`${alt} Its theme is ${name}.`}
						sizes="(min-width: 80rem) 76rem, 100vw"
						// The others load once they are chosen.
						{...(name === "Night" && { preload: true })}
						className={shown}
					/>
				))}
			</Tv>
			<fieldset className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1">
				<legend className="float-left text-muted max-sm:w-full">
					Try its other themes
				</legend>
				{THEMES.map(({ name }) => (
					<label
						key={name}
						className="flex min-h-11 cursor-pointer items-center gap-2"
					>
						<input
							type="radio"
							name="theme"
							value={name}
							defaultChecked={name === "Night"}
							className="size-4"
						/>
						{name}
					</label>
				))}
			</fieldset>
		</div>
	);
}
