// Silences compiler warnings that come from third-party native code on iOS.
//
// Why: an Xcode build lists hundreds of warnings, all in CocoaPods dependencies (React Native,
// Expo, Firebase, gesture handler, SVG...) or in their headers. None are ours to fix, and they bury
// any warning our own code would raise.
// - Pods: every pod target gets GCC_WARN_INHIBIT_ALL_WARNINGS and SWIFT_SUPPRESS_WARNINGS
//   (what CocoaPods' inhibit_all_warnings! does), set in post_install so it survives pod install.
// - Script phases without outputs (pods' and the ones pods add to the app) are marked to run on
//   every build, which they already do; that clears Xcode's "will be run during every build".
// - App target: its Swift code imports those pods' Objective-C headers, so clang reports their
//   warnings while building the app. `-Xcc -w` mutes clang's diagnostics for imported headers
//   only; warnings in our own Swift code still show.
const { withPodfile, withXcodeProject } = require('expo/config-plugins');

const MARKER = '# @generated withQuietThirdPartyWarnings';
const POST_INSTALL = 'post_install do |installer|';
const SWIFT_FLAG = '-Xcc -w';

function withQuietPods(config) {
  return withPodfile(config, (mod) => {
    const podfile = mod.modResults.contents;
    if (podfile.includes(MARKER)) return mod;
    if (!podfile.includes(POST_INSTALL)) {
      throw new Error('withQuietThirdPartyWarnings: no post_install block in the Podfile');
    }
    mod.modResults.contents = podfile.replace(
      POST_INSTALL,
      `${POST_INSTALL}
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        build_config.build_settings['GCC_WARN_INHIBIT_ALL_WARNINGS'] = 'YES'
        build_config.build_settings['SWIFT_SUPPRESS_WARNINGS'] = 'YES'
      end
      quiet_script_phases(target)
    end
`,
    );
    mod.modResults.contents += `
${MARKER}
# Script phases with no declared outputs make Xcode warn that they run on every build. They are
# meant to, so mark them that way. Pods add some to the app target while integrating, hence here.
def quiet_script_phases(target)
  target.shell_script_build_phases.each do |phase|
    no_outputs = (phase.output_paths || []).empty? && (phase.output_file_list_paths || []).empty?
    phase.always_out_of_date = '1' if no_outputs
  end
end

post_integrate do |installer|
  installer.aggregate_targets.map(&:user_project).compact.uniq.each do |project|
    project.native_targets.each { |target| quiet_script_phases(target) }
    project.save
  end
end
`;
    return mod;
  });
}

function withQuietAppHeaders(config) {
  return withXcodeProject(config, (mod) => {
    const configurations = mod.modResults.pbxXCBuildConfigurationSection();
    for (const entry of Object.values(configurations)) {
      const settings = typeof entry === 'object' && entry.buildSettings;
      // Only the app target's configurations carry a bridging header.
      if (!settings || !settings.SWIFT_OBJC_BRIDGING_HEADER) continue;
      const current = String(settings.OTHER_SWIFT_FLAGS ?? '"$(inherited)"').replace(/^"|"$/g, '');
      if (!current.includes(SWIFT_FLAG)) {
        settings.OTHER_SWIFT_FLAGS = `"${current} ${SWIFT_FLAG}"`;
      }
    }
    return mod;
  });
}

module.exports = function withQuietThirdPartyWarnings(config) {
  return withQuietAppHeaders(withQuietPods(config));
};
