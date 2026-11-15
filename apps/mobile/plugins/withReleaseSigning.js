// Release signing from Gradle properties, so the owner's keystore and passwords stay outside the
// repo (put them in ~/.gradle/gradle.properties). Without them the release build is signed with
// the debug keystore and Gradle prints a warning: such an APK is for testing only.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// cache-release-signing';

const RELEASE_CONFIG = `signingConfigs {
        release {
            if (project.hasProperty('CACHE_UPLOAD_STORE_FILE')) {
                storeFile file(CACHE_UPLOAD_STORE_FILE)
                storePassword CACHE_UPLOAD_STORE_PASSWORD
                keyAlias CACHE_UPLOAD_KEY_ALIAS
                keyPassword CACHE_UPLOAD_KEY_PASSWORD
            }
        }`;

const WARNING = `
if (!project.hasProperty('CACHE_UPLOAD_STORE_FILE')) {
    logger.warn('WARNING: CACHE_UPLOAD_STORE_FILE is not set. The release APK is signed with the DEBUG keystore (testing only). Set the CACHE_UPLOAD_* properties in ~/.gradle/gradle.properties to sign it with your own key.')
}
`;

const RELEASE_TYPE =
  /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let src = c.modResults.contents;
    if (src.includes(MARK)) return c;
    if (!/signingConfigs\s*\{/.test(src))
      throw new Error('withReleaseSigning: signingConfigs block not found');
    if (!RELEASE_TYPE.test(src))
      throw new Error('withReleaseSigning: release signingConfig line not found');
    src = src.replace(/signingConfigs\s*\{/, () => RELEASE_CONFIG);
    src = src.replace(
      RELEASE_TYPE,
      (_, head) =>
        `${head}signingConfig project.hasProperty('CACHE_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug`,
    );
    c.modResults.contents = `${src}\n${MARK}${WARNING}`;
    return c;
  });
};
