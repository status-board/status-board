import { font } from "@status-board/widgets";
import { fetch } from "expo/fetch";
import { useCallback, useEffect, useRef, useState } from "react";
import { TextInput } from "react-native";
import { HOSTED, readAddress } from "./address.ts";
import { problemWith } from "./server.ts";
import { Button, night, Page, useBack, useUnit, Words } from "./ui.tsx";

type Props = {
	onChoose: (server: string) => void;
	/** Goes back without changing anything. Missing on the first start. */
	onCancel?: () => void;
};

/** Only passes on a server that works. */
function useCheck(onChoose: (server: string) => void) {
	const [checking, setChecking] = useState(false);
	const [problem, setProblem] = useState<string>();
	const gone = useRef(false);
	useEffect(() => {
		gone.current = false;
		return () => {
			gone.current = true;
		};
	}, []);

	async function check(text: string) {
		if (checking) return;
		const read = readAddress(text);
		if ("problem" in read) return setProblem(read.problem);
		setChecking(true);
		setProblem(undefined);
		const found = await problemWith(read.server, fetch);
		if (gone.current) return;
		setChecking(false);
		if (found) setProblem(found);
		else onChoose(read.server);
	}

	return { check, checking, problem };
}

/** Asks which server this TV belongs to. */
export function Setup({ onChoose, onCancel }: Props) {
	const [typing, setTyping] = useState(false);
	const { check, checking, problem } = useCheck(onChoose);
	const stopTyping = useCallback(() => setTyping(false), []);
	useBack(typing ? undefined : onCancel);

	if (typing) return <OwnServer onChoose={onChoose} onCancel={stopTyping} />;
	return (
		<Page title="Where is your Status Board?">
			<Words>Use the hosted version, or a server that you run yourself.</Words>
			<Button first onPress={() => check(HOSTED)}>
				{HOSTED.replace("https://", "")}
			</Button>
			<Button onPress={() => setTyping(true)}>My own server</Button>
			{onCancel && <Button onPress={onCancel}>Back</Button>}
			{checking && <Words>Checking…</Words>}
			{problem && <Words warning>{problem}</Words>}
		</Page>
	);
}

function OwnServer({ onChoose, onCancel }: Required<Props>) {
	const u = useUnit();
	const [text, setText] = useState("");
	const [focused, setFocused] = useState(false);
	const { check, checking, problem } = useCheck(onChoose);
	useBack(onCancel);

	return (
		<Page title="Your own server">
			<Words>Type the address that you open in a browser.</Words>
			<TextInput
				autoFocus
				accessibilityLabel="Address"
				autoCapitalize="none"
				autoCorrect={false}
				keyboardType="url"
				returnKeyType="go"
				placeholder="192.168.1.20:3000"
				placeholderTextColor={night.textMuted}
				value={text}
				onChangeText={setText}
				onSubmitEditing={() => check(text)}
				onFocus={() => setFocused(true)}
				onBlur={() => setFocused(false)}
				style={{
					width: 1200 * u,
					paddingHorizontal: 40 * u,
					paddingVertical: 20 * u,
					borderRadius: night.radius * u,
					borderWidth: 4 * u,
					borderColor: focused ? night.text : night.surface,
					fontFamily: font.regular,
					fontSize: 48 * u,
					color: night.text,
					backgroundColor: night.surface,
				}}
			/>
			<Button onPress={() => check(text)}>Connect</Button>
			<Button onPress={onCancel}>Back</Button>
			{checking && <Words>Checking…</Words>}
			{problem && <Words warning>{problem}</Words>}
		</Page>
	);
}
