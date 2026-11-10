// Creates the single owner of this Cache instance, or resets the owner's sign-in (recovery).
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment; asks only for a password.
//
// Cache never sends the password to the server: it sends a secret derived from it (Argon2id,
// see packages/crypto/src/kdf.ts deriveAuthSecret). This script derives the same secret.
// Run it again on an instance that already has an owner to reset the owner's sign-in password
// from the server with the service-role key. A reset does NOT touch the vault: the vault key
// stays wrapped by the password it was set up with, so reset to that same password to keep
// the vault readable, or choose a new one and accept the vault needs the old one.
// An instance created before the derived secret (GoTrue still holds the raw password) recovers by
// running this once with the same password.
import { createInterface } from 'node:readline';
import { createRequire } from 'node:module';
import { Writable } from 'node:stream';

const OWNER_EMAIL = 'owner@cache.invalid';
// Must stay identical to AUTH_KDF_PARAMS and the salt in packages/crypto/src/kdf.ts.
const AUTH_PARAMS = { m: 19456, t: 2, p: 1, dkLen: 32 };
const KNOWN_ANSWER = ['fake-password', 'Q2KRJogKqKQ-2_uasmu2gihAqP0Zf9u68oEA1gwZZ8E'];

const { argon2id } = createRequire(new URL('../packages/crypto/package.json', import.meta.url))(
  '@noble/hashes/argon2',
);

function deriveAuthSecret(password) {
  const salt = new TextEncoder().encode(`cache-auth-v1:${OWNER_EMAIL}`);
  const raw = argon2id(new TextEncoder().encode(password.normalize('NFC')), salt, AUTH_PARAMS);
  return Buffer.from(raw).toString('base64url');
}

const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.');
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

async function findOwner() {
  const res = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=1`, { headers });
  if (!res.ok) throw new Error(`Could not check for an existing owner (HTTP ${res.status}).`);
  const body = await res.json();
  return body.users?.[0] ?? null;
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

function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    }),
  );
}

try {
  if (deriveAuthSecret(KNOWN_ANSWER[0]) !== KNOWN_ANSWER[1]) {
    console.error('The password derivation does not match the app. Update this script. Nothing changed.');
    process.exit(1);
  }

  const owner = await findOwner();
  if (owner) {
    const yes = await ask(
      'This instance already has an owner. Reset the sign-in password? (type "reset"): ',
    );
    if (yes.trim() !== 'reset') {
      console.error('Nothing changed.');
      process.exit(1);
    }
  }

  const password = await askHidden('Choose a password (min 10 characters): ');
  if (password.length < 10) {
    console.error('Password is too short.');
    process.exit(1);
  }
  const again = await askHidden('Repeat password: ');
  if (again !== password) {
    console.error('Passwords do not match.');
    process.exit(1);
  }

  const secret = deriveAuthSecret(password);
  const res = owner
    ? await fetch(`${url}/auth/v1/admin/users/${owner.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ password: secret }),
      })
    : await fetch(`${url}/auth/v1/admin/users`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: OWNER_EMAIL, password: secret, email_confirm: true }),
      });
  if (!res.ok) {
    console.error(`Could not ${owner ? 'reset' : 'create'} the owner (HTTP ${res.status}).`);
    process.exit(1);
  }
  console.log(
    owner
      ? 'Sign-in password reset. The vault is unchanged and still needs its original password.'
      : 'Owner created. Sign in with the server address and your password.',
  );
} catch (err) {
  console.error(err instanceof Error ? err.message : 'Setup failed.');
  process.exit(1);
}
