// Gradle release build, then copies the APK to <repo>/.tmp (gitignored).
// Signed with the CACHE_UPLOAD_* Gradle properties when set, else with the debug key (testing only).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const android = resolve(app, 'android');
if (!existsSync(android)) {
  console.error('No android/ folder: run `npm run prebuild -w @cache/mobile` first.');
  process.exit(1);
}

// Hoisted Expo tools resolve 'expo' from the repo root, but React 19 forces it into this workspace.
const env = {
  ...process.env,
  EXPO_NO_TELEMETRY: '1',
  NODE_ENV: 'production',
  NODE_PATH: resolve(app, 'node_modules'),
};
const win = process.platform === 'win32';
// Real phones are arm64; set CACHE_ABIS=arm64-v8a,armeabi-v7a,x86_64 for a wider APK.
// Gradle only watches apps/mobile, so a change in packages/* alone would ship the old JS bundle.
const args = [
  ':app:createBundleReleaseJsAndAssets',
  '--rerun',
  'assembleRelease',
  '--no-daemon',
  `-PreactNativeArchitectures=${env.CACHE_ABIS ?? 'arm64-v8a'}`,
];
if (env.CACHE_JAVA_HOME) args.push(`-Dorg.gradle.java.home=${env.CACHE_JAVA_HOME}`);
const r = spawnSync(win ? `"${resolve(android, 'gradlew.bat')}"` : './gradlew', args, {
  cwd: android,
  env,
  stdio: 'inherit',
  shell: win,
});
if (r.status !== 0) process.exit(r.status ?? 1);

const apk = resolve(android, 'app/build/outputs/apk/release/app-release.apk');
const out = resolve(app, '../../.tmp');
mkdirSync(out, { recursive: true });
copyFileSync(apk, resolve(out, 'cache-release.apk'));
console.log(`APK: .tmp/cache-release.apk (${(statSync(apk).size / 1048576).toFixed(1)} MB)`);
