// React Native for browsers. react-native-svg also imports parts that only exist
// in apps. It never uses them in a browser, but bundlers stop if they're missing.
export * from "react-native-web";

const nothing = () => null;

export const codegenNativeComponent = nothing;
export const codegenNativeCommands = nothing;
export const TurboModuleRegistry = { get: nothing, getEnforcing: nothing };
