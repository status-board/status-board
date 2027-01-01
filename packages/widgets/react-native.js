// React Native for browsers, for bundlers that can't skip single files the way
// web.ts does. react-native-svg asks for these modules but doesn't use them there.
export * from "react-native-web";

export const TurboModuleRegistry = {
	get: () => null,
	getEnforcing: () => null,
};
