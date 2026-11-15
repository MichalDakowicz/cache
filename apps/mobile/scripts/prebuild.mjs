// Clean native prebuild (CNG): android/ is generated and gitignored.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, EXPO_NO_TELEMETRY: '1' };
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

// The app imports the compiled native tokens.
run('npm', ['run', 'build', '-w', '@cache/tokens'], resolve(app, '../..'));
run(npx, ['expo', 'prebuild', '-p', 'android', '--clean', '--no-install'], app);

const sdk = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT ?? 'C:/Android/sdk';
writeFileSync(resolve(app, 'android/local.properties'), `sdk.dir=${sdk.replaceAll('\\', '/')}\n`);
