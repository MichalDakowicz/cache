// Creates the single owner of this Cache instance. Run once.
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment; asks only for a password.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const OWNER_EMAIL = 'owner@cache.invalid';
const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.');
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

async function ownerExists() {
  const res = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=1`, { headers });
  if (!res.ok) throw new Error(`Could not check for an existing owner (HTTP ${res.status}).`);
  const body = await res.json();
  return (body.users?.length ?? 0) > 0;
}

function askHidden(question) {
  return new Promise((resolve) => {
    let muted = false;
    const out = new Writable({
      write(chunk, enc, cb) {
        if (!muted) process.stdout.write(chunk, enc);
        cb();
      },
    });
    const rl = createInterface({ input: process.stdin, output: out, terminal: true });
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    muted = true;
  });
}

try {
  if (await ownerExists()) {
    console.error('This instance already has an owner. Nothing changed.');
    process.exit(1);
  }

  const password = await askHidden('Choose a password (min 12 characters): ');
  if (password.length < 12) {
    console.error('Password is too short.');
    process.exit(1);
  }
  const again = await askHidden('Repeat password: ');
  if (again !== password) {
    console.error('Passwords do not match.');
    process.exit(1);
  }

  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email: OWNER_EMAIL, password, email_confirm: true }),
  });
  if (!res.ok) {
    console.error(`Could not create the owner (HTTP ${res.status}).`);
    process.exit(1);
  }
  console.log('Owner created. Sign in with the server address and your password.');
} catch (err) {
  console.error(err instanceof Error ? err.message : 'Setup failed.');
  process.exit(1);
}
