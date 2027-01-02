import { getRandomBytes } from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createMemory } from "./memory.ts";

const KEY = "status-board-screen";

// Apple TV apps can only keep files in their cache, which the system may empty.
const folder = Platform.OS === "ios" ? Paths.cache : Paths.document;
const file = new File(folder, "last-picture.json");

/** The Keychain on Apple TV, and a file encrypted by the Keystore on Android. */
export const memory = createMemory({
	secret: {
		read: () => SecureStore.getItem(KEY),
		write: (text) =>
			SecureStore.setItem(KEY, text, {
				// Another TV set up from this one's backup is another screen.
				keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
			}),
	},
	picture: {
		read: () => (file.exists ? file.textSync() : null),
		write: (text) => file.writeSync(text),
	},
	newToken: () =>
		Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join(
			"",
		),
});
