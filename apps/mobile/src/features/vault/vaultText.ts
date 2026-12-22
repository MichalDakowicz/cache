// The web's vault wording and matching; kept here until both apps read it from core.
import { reusedPasswordTitles, stripWww, weakPasswordIds, type VaultItem } from '@cache/core';

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

const withScheme = (url: string): string => {
  const t = url.trim();
  return !t || HAS_SCHEME.test(t) ? t : `https://${t}`;
};

const parse = (url: string): URL | null => {
  try {
    return new URL(withScheme(url));
  } catch {
    return null;
  }
};

/** The address to open; null when it is empty or not a web address. */
export function openableUrl(url: string): string | null {
  const parsed = url.trim() ? parse(url) : null;
  return parsed && (parsed.protocol === 'http:' || parsed.protocol === 'https:')
    ? parsed.href
    : null;
}

const urlHost = (url: string): string => (url.trim() ? parse(url)?.hostname || url.trim() : '');

const siteHost = (url: string): string => {
  const host = url.trim() ? parse(url)?.hostname : '';
  return host ? stripWww(host) : url.trim();
};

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
function mainLabel(host: string): string {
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
export function subLine(login: Pick<VaultItem, 'title' | 'username' | 'url'>): string {
  const username = login.username.trim();
  const host = siteHost(login.url);
  if (!username) return host;
  return !host || repeatsTitle(login.title, host) ? username : `${username} · ${host}`;
}

export const badgeLetter = (title: string): string =>
  Array.from(title.trim())[0]?.toUpperCase() ?? '';

/** Matches the title, the username or the website's host; the password is never searched. */
export function filterLogins(logins: VaultItem[], query: string): VaultItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return logins;
  return logins.filter((l) =>
    [l.title, l.username, urlHost(l.url)].some((text) => text.toLowerCase().includes(q)),
  );
}

const ago = (count: number, unit: string): string =>
  `${count} ${unit}${count === 1 ? '' : 's'} ago`;

/** `Changed 3 months ago`, as the detail header reads. */
export function changedLabel(iso: string, now: number = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  const when =
    mins < 1
      ? 'just now'
      : mins < 60
        ? ago(mins, 'minute')
        : hours < 24
          ? ago(hours, 'hour')
          : days < 30
            ? ago(days, 'day')
            : days < 365
              ? ago(Math.floor(days / 30), 'month')
              : ago(Math.floor(days / 365), 'year');
  return `Changed ${when}`;
}

/** `This password is also used for Steam, Proton and 2 more.` */
function reuseSentence(titles: string[]): string {
  const names = [...new Set(titles)];
  const head = names.slice(0, 2);
  const rest = names.length - head.length;
  const list =
    rest > 0
      ? `${head.join(', ')} and ${rest} more`
      : head.length === 2
        ? `${head[0]} and ${head[1]}`
        : (head[0] ?? '');
  return `This password is also used for ${list}.`;
}

/** The one line under a login's fields: reuse first, else weak, else nothing. */
export function warnFor(id: string, items: VaultItem[]): string | null {
  const reused = reusedPasswordTitles(items).get(id);
  if (reused?.length) return reuseSentence(reused);
  return weakPasswordIds(items).includes(id) ? 'This password is weak.' : null;
}
