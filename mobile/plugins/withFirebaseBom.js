// Pins the Firebase Android BoM used by React Native Firebase.
//
// Why: @react-native-firebase 27 defaults to BoM 35 (firebase-auth 25), which ships Kotlin 2.4
// metadata. Expo SDK 58 builds with Kotlin 2.2, so :react-native-firebase_auth fails to compile
// ("binary version of its metadata is 2.4.0, expected version is 2.2.0").
// BoM 34.19.0 builds with Kotlin 2.2. RNFB maintainers call this override unsupported:
// remove this plugin once the Expo SDK uses Kotlin >= 2.4.
// https://github.com/invertase/react-native-firebase/issues/9418
// https://rnfirebase.io/ ("Overriding Native SDK Versions")
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// @generated withFirebaseBom';

module.exports = function withFirebaseBom(config, { bom }) {
  if (!bom) throw new Error('withFirebaseBom: pass { bom: "<version>" }');
  return withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('withFirebaseBom: expected a Groovy android/build.gradle');
    }
    if (!mod.modResults.contents.includes(MARKER)) {
      mod.modResults.contents += `
${MARKER}
project.ext {
  set('react-native', [
    versions: [
      firebase: [bom: '${bom}'],
    ],
  ])
}
`;
    }
    return mod;
  });
};
