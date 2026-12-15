// Applies the React Native Firebase config plugins (app, auth, crashlytics) only on the platforms whose
// Firebase config file is present.
//
// Why: the RNFB plugins throw during prebuild of a platform whose file is missing
// (google-services.json for Android, GoogleService-Info.plist for iOS). This lets a machine
// that has only one of the two files still prebuild the other platform; that build then runs
// without Firebase, and phone login shows its "not available in this build" message.
//
// How: the plugins are applied as usual, then the native changes ("mods") they registered for a
// disabled platform are dropped by restoring that platform's mods as they were before.
const { withPlugins } = require('expo/config-plugins');

// Crashlytics' plugin changes Android only (Gradle plugin); iOS needs nothing from it.
const RNFB_PLUGINS = [
  '@react-native-firebase/app',
  '@react-native-firebase/auth',
  '@react-native-firebase/crashlytics',
];

module.exports = function withFirebasePlatforms(config, { android = false, ios = false } = {}) {
  if (!android && !ios) return config;

  const before = { android: { ...config.mods?.android }, ios: { ...config.mods?.ios } };
  const result = withPlugins(config, RNFB_PLUGINS);

  for (const [platform, enabled] of Object.entries({ android, ios })) {
    if (!enabled && result.mods) result.mods[platform] = before[platform];
  }
  return result;
};
