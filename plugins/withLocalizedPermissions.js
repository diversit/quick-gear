const { withDangerousMod, withXcodeProject } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const LOCALIZATIONS = {
  en: {
    NSBluetoothAlwaysUsageDescription:
      'This app uses Bluetooth to control your Zwift Hub trainer.',
    NSBluetoothPeripheralUsageDescription:
      'This app uses Bluetooth to control your Zwift Hub trainer.',
  },
  nl: {
    NSBluetoothAlwaysUsageDescription:
      'Deze app gebruikt Bluetooth om je Zwift Hub trainer te bedienen.',
    NSBluetoothPeripheralUsageDescription:
      'Deze app gebruikt Bluetooth om je Zwift Hub trainer te bedienen.',
  },
};

function toInfoPlistStrings(entries) {
  return Object.entries(entries)
    .map(([key, value]) => `"${key}" = "${value}";`)
    .join('\n');
}

/**
 * Writes <lang>.lproj/InfoPlist.strings inside the iOS project directory.
 */
const withInfoPlistStrings = (config) =>
  withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const iosDir = path.join(cfg.modRequest.platformProjectRoot);
      for (const [lang, entries] of Object.entries(LOCALIZATIONS)) {
        const lprojDir = path.join(iosDir, `${lang}.lproj`);
        fs.mkdirSync(lprojDir, { recursive: true });
        fs.writeFileSync(
          path.join(lprojDir, 'InfoPlist.strings'),
          toInfoPlistStrings(entries) + '\n',
          'utf8',
        );
      }
      return cfg;
    },
  ]);

/**
 * Adds the localized InfoPlist.strings files to the Xcode project and registers
 * the required known regions so Xcode picks them up at build time.
 */
const withKnownRegions = (config) =>
  withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;

    // Add knownRegions
    const pbxProject = project.pbxProjectSection();
    const projectKey = Object.keys(pbxProject).find((k) => !k.endsWith('_comment'));
    if (projectKey) {
      const proj = pbxProject[projectKey];
      const existing = new Set(proj.knownRegions ?? []);
      for (const lang of Object.keys(LOCALIZATIONS)) {
        existing.add(lang);
      }
      proj.knownRegions = [...existing];
    }

    return cfg;
  });

module.exports = (config) => withKnownRegions(withInfoPlistStrings(config));
