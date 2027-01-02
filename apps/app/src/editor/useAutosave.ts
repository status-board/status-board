import type { Dashboard } from "@status-board/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveDashboard } from "@/app/actions";

export type SaveState =
	| { state: "saved" | "saving" }
	| { state: "failed" | "conflict"; message: string };

const PAUSE = 600;

/** Saves the draft shortly after each change, one save at a time. */
export function useAutosave(id: string, revision: number, board: Dashboard) {
	const [status, setStatus] = useState<SaveState>({ state: "saved" });
	const latest = useRef(board);
	const saved = useRef({ board, revision });
	const sending = useRef<Promise<boolean>>(undefined);
	latest.current = board;

	const send = useCallback(async (): Promise<boolean> => {
		while (latest.current !== saved.current.board) {
			const next = latest.current;
			setStatus({ state: "saving" });
			try {
				const result = await saveDashboard(id, saved.current.revision, next);
				if (!result.ok) {
					setStatus({
						state: result.conflict ? "conflict" : "failed",
						message: result.message,
					});
					return false;
				}
				saved.current = { board: next, revision: result.value };
			} catch {
				setStatus({ state: "failed", message: "Couldn't save your changes." });
				return false;
			}
		}
		setStatus({ state: "saved" });
		return true;
	}, [id]);

	/** Saves what's left. Resolves to the saved revision, or null if it failed. */
	const flush = useCallback(async (): Promise<number | null> => {
		sending.current ??= send().finally(() => {
			sending.current = undefined;
		});
		return (await sending.current) ? saved.current.revision : null;
	}, [send]);

	/** Takes over a draft that the server saved by itself. */
	const adopt = useCallback((board: Dashboard, revision: number) => {
		saved.current = { board, revision };
	}, []);

	const conflict = status.state === "conflict";
	useEffect(() => {
		if (board === saved.current.board || conflict) return;
		const timer = setTimeout(flush, PAUSE);
		return () => clearTimeout(timer);
	}, [board, flush, conflict]);

	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (latest.current !== saved.current.board) event.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => {
			window.removeEventListener("beforeunload", warn);
			// Going to another page within the app.
			if (latest.current !== saved.current.board) flush();
		};
	}, [flush]);

	return { status, flush, adopt };
}
