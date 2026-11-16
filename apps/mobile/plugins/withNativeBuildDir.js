// Windows only: CMake and ninja fail on paths over 260 characters, and the native modules' generated
// sources sit deep inside a repo checkout. CACHE_CXX_DIR (a short directory such as C:/b) moves the
// app's CMake staging directory there. Unset, nothing changes.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// cache-native-build-dir';

module.exports = function withNativeBuildDir(config) {
  return withAppBuildGradle(config, (c) => {
    const src = c.modResults.contents;
    if (src.includes(MARK)) return c;
    if (!/^android\s*\{/m.test(src)) throw new Error('withNativeBuildDir: android block not found');
    c.modResults.contents = src.replace(
      /^android\s*\{/m,
      `android {
    ${MARK}
    if (System.getenv('CACHE_CXX_DIR')) {
        externalNativeBuild {
            cmake {
                buildStagingDirectory = file(System.getenv('CACHE_CXX_DIR'))
            }
        }
    }`,
    );
    return c;
  });
};
