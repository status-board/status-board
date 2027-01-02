"use client";

import type { Dashboard, WidgetData } from "@status-board/schema";
import { Board } from "@status-board/widgets";
import type { ReactNode } from "react";
import { useWidth } from "./useWidth";

type Props = {
	dashboard: Dashboard;
	data: Record<string, WidgetData | undefined>;
	stale?: Record<string, string>;
	/** Drawn on top, at the same size. */
	children?: (size: { width: number; height: number }) => ReactNode;
};

const TV = { width: 1920, height: 1080 };

/** A dashboard on a TV that is as wide as the space it gets. */
export function TvPreview({ dashboard, data, stale, children }: Props) {
	const [frame, width] = useWidth();
	const size = { width, height: (width * 9) / 16 };
	return (
		<div className="rounded-md bg-bezel p-[0.6%] shadow-[0_0.8cqw_2cqw_rgb(0_0_0/0.28)]">
			<div ref={frame} className="relative aspect-video overflow-hidden">
				{/* Drawn in the browser only, which knows the size and time zone. */}
				{width > 0 && (
					<>
						{/* Scaled down from the size of a TV, so that the text breaks and
						    cuts off in the same places. */}
						<div
							className="absolute top-0 left-0 origin-top-left"
							style={{ transform: `scale(${width / TV.width})` }}
						>
							<Board
								dashboard={dashboard}
								data={data}
								{...(stale && { stale })}
								{...TV}
							/>
						</div>
						{children?.(size)}
					</>
				)}
			</div>
		</div>
	);
}
