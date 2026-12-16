// Signs the release APK with Milk Log's own key instead of the public debug key.
// The key and its passwords live OUTSIDE the repo, in ~/milklog-keys/keystore.properties.
// If that file is missing (for example on another computer) the build falls back to the debug key
// and prints a warning, so a test build never fails because of signing.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// milklog-release-signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;

    const loader = `${MARK}
def milklogKeys = new Properties()
def milklogKeysFile = new File(System.getProperty('user.home'), 'milklog-keys/keystore.properties')
if (milklogKeysFile.exists()) { milklogKeysFile.withInputStream { milklogKeys.load(it) } }
`;
    g = g.replace(/\nandroid \{/, `\n${loader}\nandroid {`);

    g = g.replace(
      /signingConfigs \{\s*debug \{/,
      `signingConfigs {
        release {
            if (milklogKeys.getProperty('storeFile')) {
                storeFile file(milklogKeys.getProperty('storeFile'))
                storePassword milklogKeys.getProperty('storePassword')
                keyAlias milklogKeys.getProperty('keyAlias')
                keyPassword milklogKeys.getProperty('keyPassword')
            }
        }
        debug {`,
    );

    g = g.replace(
      /(release \{\s*\/\/ Caution![^\n]*\n[^\n]*\n\s*)signingConfig signingConfigs\.debug/,
      `$1if (milklogKeys.getProperty('storeFile')) {
                signingConfig signingConfigs.release
            } else {
                logger.warn('WARNING: ~/milklog-keys/keystore.properties not found, signing with the debug key')
                signingConfig signingConfigs.debug
            }`,
    );

    if (!g.includes('signingConfigs.release')) throw new Error('withReleaseSigning: could not patch build.gradle');
    cfg.modResults.contents = g;
    return cfg;
  });
};
