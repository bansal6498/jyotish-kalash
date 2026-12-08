// Turns off Xcode's user script sandboxing (ENABLE_USER_SCRIPT_SANDBOXING) for the app target.
//
// Why: the generated project enables it, and React Native's "Bundle React Native code and images"
// phase (react-native-xcode.sh) writes ip.txt into the .app so a debug build on a physical iPhone
// knows the Mac's IP for Metro. Xcode's sandbox denies that write and the build fails with
// "Sandbox: bash deny file-write-data .../JyotishKalash.app/ip.txt".
const { withXcodeProject } = require('expo/config-plugins');

module.exports = function withNoScriptSandboxing(config) {
  return withXcodeProject(config, (mod) => {
    const configurations = mod.modResults.pbxXCBuildConfigurationSection();
    for (const entry of Object.values(configurations)) {
      if (typeof entry === 'object' && entry.buildSettings) {
        entry.buildSettings.ENABLE_USER_SCRIPT_SANDBOXING = 'NO';
      }
    }
    return mod;
  });
};
