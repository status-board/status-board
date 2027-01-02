import { Drift } from "@status-board/screen";
import { Board, look } from "@status-board/widgets";
import { sampleDashboard, useSampleData } from "@status-board/widgets/sample";
import { useKeepAwake } from "expo-keep-awake";
import { useWindowDimensions } from "react-native";
import { useBack } from "./ui.tsx";

type Props = {
	/** Holds everything still, for comparing screens. */
	step?: number | undefined;
	/** Milliseconds between updates. */
	every?: number | undefined;
	onClose?: () => void;
};

/** A dashboard with made-up data, which needs no server. */
export function Example({ step, every, onClose }: Props) {
	const size = useWindowDimensions();
	const data = useSampleData({ step, every });
	useKeepAwake();
	useBack(onClose);
	return (
		<Drift color={look(sampleDashboard.theme).page} still={step !== undefined}>
			<Board {...size} dashboard={sampleDashboard} data={data} />
		</Drift>
	);
}
