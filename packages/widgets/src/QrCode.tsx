import encode from "qr";
import { PixelRatio, View } from "react-native";
import Svg, { Path } from "react-native-svg";

/** Scanners need this many empty squares on each side. */
const MARGIN = 4;

/** Draws the dark squares, with those next to each other in one piece. */
export function qrPath(rows: boolean[][]): string {
	let path = "";
	rows.forEach((row, y) => {
		for (let x = 0; x < row.length; x++) {
			const start = x;
			while (row[x]) x++;
			if (x > start) path += `M${start} ${y}h${x - start}v1H${start}z`;
		}
	});
	return path;
}

/**
 * A QR code, always black on white because some scanners can't read it the other
 * way around. It can be a little smaller than `size`, so that each square is a
 * whole number of pixels and its edges stay sharp.
 */
export function QrCode({
	text,
	label,
	size,
}: {
	text: string;
	label: string;
	size: number;
}) {
	const rows = encode(text, "raw", { ecc: "medium", border: MARGIN });
	const pixels = PixelRatio.get();
	const square = Math.max(1, Math.floor((size * pixels) / rows.length));
	const side = (square * rows.length) / pixels;
	return (
		<View
			accessible
			accessibilityRole="image"
			accessibilityLabel={label}
			style={{ width: side, height: side, backgroundColor: "#ffffff" }}
		>
			<Svg
				width={side}
				height={side}
				viewBox={`0 0 ${rows.length} ${rows.length}`}
			>
				<Path d={qrPath(rows)} fill="#000000" />
			</Svg>
		</View>
	);
}
