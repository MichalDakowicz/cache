import { stripWww } from '../secrets/import/host';
import { type VaultLogin } from '../secrets';

export type LoginFields = Pick<
  VaultLogin,
  'title' | 'username' | 'password' | 'url' | 'notes' | 'totp'
>;

export const EMPTY_FIELDS: LoginFields = {
  title: '',
  username: '',
  password: '',
  url: '',
  notes: '',
  totp: '',
};

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/** A stored address without a scheme is read as https. */
export const withScheme = (url: string): string => {
  const t = url.trim();
  return !t || HAS_SCHEME.test(t) ? t : `https://${t}`;
};

/** The address to open in a new tab; null when it is empty or not a web address. */
export function openableUrl(url: string): string | null {
  const full = withScheme(url);
  if (!full) return null;
  try {
    const parsed = new URL(full);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/** `github.com` for `https://github.com/login`; what was typed when it cannot be read as an address. */
export function urlHost(url: string): string {
  const t = url.trim();
  if (!t) return '';
  try {
    return new URL(withScheme(t)).hostname || t;
  } catch {
    return t;
  }
}

/** The host as a name for a login: a parsed address loses a leading `www.`; text that is not one stays as typed. */
export function siteName(url: string): string {
  const t = url.trim();
  if (!t) return '';
  try {
    const host = new URL(withScheme(t)).hostname;
    return host ? stripWww(host) : t;
  } catch {
    return t;
  }
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** Public suffixes of two parts that are common enough to be worth knowing without a list. */
const TWO_PART_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.jp',
  'co.nz',
  'co.in',
  'co.za',
  'com.br',
  'com.pl',
]);

/** The label a site is known by: the one before the public suffix ("example" for www.example.co.uk). */
export function mainLabel(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  if (labels.length < 2) return labels[0] ?? '';
  const suffix = labels.slice(-2).join('.');
  const at = labels.length >= 3 && TWO_PART_SUFFIXES.has(suffix) ? -3 : -2;
  return labels.at(at) ?? '';
}

/**
 * Whether the host says nothing the title does not: the same, inside it, or its main label
 * ("github") standing in it as a word. IP addresses have no label to repeat.
 */
function repeatsTitle(title: string, host: string): boolean {
  const t = title.trim().toLowerCase();
  const h = host.toLowerCase();
  if (!t || !h) return false;
  if (t.includes(h)) return true;
  if (IPV4.test(h)) return false;
  const main = mainLabel(h);
  return main.length > 0 && t.split(/[^\p{L}\p{N}]+/u).includes(main);
}

/** `admin · 192.168.1.1`; the host is dropped next to a username when it only repeats the title. */
export function subLine(login: Pick<LoginFields, 'title' | 'username' | 'url'>): string {
  const username = login.username.trim();
  const host = siteName(login.url);
  if (!username) return host;
  return !host || repeatsTitle(login.title, host) ? username : `${username} · ${host}`;
}

export const badgeLetter = (title: string): string =>
  Array.from(title.trim())[0]?.toUpperCase() ?? '';

/** The title to save: what was typed, else the website's host, else the username. */
export const titleFor = (f: Pick<LoginFields, 'title' | 'username' | 'url'>): string =>
  f.title.trim() || siteName(f.url) || f.username.trim();

/** A setup key loses its spaces; an otpauth link is only trimmed. */
export const storedTotp = (input: string): string => {
  const t = input.trim();
  return t.toLowerCase().startsWith('otpauth://') ? t : t.replace(/\s+/g, '');
};

/** Fields as they are stored: the typed password and notes are kept exactly. */
export const tidy = (f: LoginFields): LoginFields => ({
  title: titleFor(f),
  username: f.username.trim(),
  password: f.password,
  url: f.url.trim(),
  notes: f.notes,
  totp: storedTotp(f.totp),
});

const KEYS = Object.keys(EMPTY_FIELDS) as (keyof LoginFields)[];

/**
 * Only the fields that differ from the snapshot the edit started from. Saving just these means
 * a tab with an older snapshot cannot put back what another tab changed meanwhile.
 */
export function changedFields(before: LoginFields, next: LoginFields): Partial<LoginFields> {
  const was = tidy(before);
  const patch: Partial<LoginFields> = {};
  for (const key of KEYS) if (next[key] !== was[key]) patch[key] = next[key];
  return patch;
}

/** Matches the title, the username or the website's host; the password is never searched. */
export function filterLogins<T extends LoginFields>(logins: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return logins;
  return logins.filter((l) =>
    [l.title, l.username, urlHost(l.url)].some((text) => text.toLowerCase().includes(q)),
  );
}

const MINUTE = 60_000;

function ago(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

/** `3 months ago`; `just now` inside the first minute. */
export function agoLabel(iso: string, now: number = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / MINUTE);
  if (mins < 1) return 'just now';
  if (mins < 60) return ago(mins, 'minute');
  const hours = Math.floor(mins / 60);
  if (hours < 24) return ago(hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days < 30) return ago(days, 'day');
  if (days < 365) return ago(Math.floor(days / 30), 'month');
  return ago(Math.floor(days / 365), 'year');
}

/** `Changed 3 months ago`, as the detail header reads. */
export const changedLabel = (iso: string, now: number = Date.now()): string =>
  `Changed ${agoLabel(iso, now)}`;

/** `Replaced 3 months ago`, as an old password in the history reads. */
export const replacedLabel = (iso: string, now: number = Date.now()): string =>
  `Replaced ${agoLabel(iso, now)}`;
