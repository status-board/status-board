const { withPodfile } = require("expo/config-plugins");

// react-native-svg looks for a folder called react-native. pnpm names it after
// the TV version of React Native, so the lookup fails without this.
const LINE =
	"ENV['REACT_NATIVE_NODE_MODULES_DIR'] ||= File.expand_path('../node_modules', __dir__)\n";

module.exports = (config) =>
	withPodfile(config, (mod) => {
		mod.modResults.contents = LINE + mod.modResults.contents;
		return mod;
	});
