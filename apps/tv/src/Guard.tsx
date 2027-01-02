import type { View } from "@status-board/screen";
import { Component, type ReactNode } from "react";

type Props = {
	view: View | undefined;
	fallback: ReactNode;
	children: ReactNode;
};

/**
 * An app can be older than its server and get something it can't draw. Without
 * this it would close, and again each time it starts with the saved picture.
 */
export class Guard extends Component<Props, { failed: boolean }> {
	override state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	override componentDidUpdate(before: Props) {
		if (this.state.failed && before.view !== this.props.view) {
			this.setState({ failed: false });
		}
	}

	override render() {
		return this.state.failed ? this.props.fallback : this.props.children;
	}
}
