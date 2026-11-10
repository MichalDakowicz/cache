import { describe, expect, it } from 'vitest';
// The function folder is deployed as-is, so its pure helpers stay there and are tested from here.
import {
  decodeEntities,
  extractTitle,
  isBlockedHostname,
  isBlockedIp,
  parseHttpUrl,
} from '../../../supabase/functions/link-title/lib';

describe('parseHttpUrl', () => {
  it('accepts plain http and https', () => {
    expect(parseHttpUrl('https://example.com/a?b=1')?.hostname).toBe('example.com');
    expect(parseHttpUrl('http://example.com:80/')).not.toBeNull();
    expect(parseHttpUrl('https://example.com:443/')).not.toBeNull();
  });
  it('rejects other schemes, credentials, ports, junk and long urls', () => {
    for (const bad of [
      'ftp://example.com',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'https://user:pw@example.com',
      'https://user@example.com',
      'https://example.com:8080/',
      'nope',
      '',
      `https://example.com/${'a'.repeat(2100)}`,
    ]) {
      expect(parseHttpUrl(bad)).toBeNull();
    }
    expect(parseHttpUrl(42)).toBeNull();
  });
});

describe('isBlockedIp', () => {
  it('blocks private, loopback, link-local, CGNAT, multicast and unspecified v4', () => {
    for (const ip of [
      '0.0.0.0',
      '10.1.2.3',
      '127.0.0.1',
      '100.64.0.1',
      '100.127.255.255',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '224.0.0.1',
      '255.255.255.255',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });
  it('allows public v4', () => {
    for (const ip of [
      '8.8.8.8',
      '1.1.1.1',
      '172.15.0.1',
      '172.32.0.1',
      '100.63.0.1',
      '100.128.0.1',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });
  it('blocks private v6 and v4 hidden inside v6', () => {
    for (const ip of [
      '::',
      '::1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:10.0.0.1',
      '64:ff9b::a00:1',
      '[::1]',
      'not-an-ip:',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });
  it('allows public v6', () => {
    expect(isBlockedIp('2606:4700:4700::1111')).toBe(false);
    expect(isBlockedIp('::ffff:8.8.8.8')).toBe(false);
  });
});

describe('isBlockedHostname', () => {
  it('blocks local and docker names and IP literals in private ranges', () => {
    for (const h of [
      'localhost',
      'LOCALHOST.',
      'foo.localhost',
      'host.docker.internal',
      'db.internal',
      'printer.local',
      'intranet',
      '127.0.0.1',
      '[::1]',
      '192.168.0.10',
    ]) {
      expect(isBlockedHostname(h), h).toBe(true);
    }
  });
  it('allows public names and addresses', () => {
    expect(isBlockedHostname('example.com')).toBe(false);
    expect(isBlockedHostname('8.8.8.8')).toBe(false);
  });
});

describe('decodeEntities', () => {
  it('decodes named and numeric entities and leaves unknown ones', () => {
    expect(decodeEntities('Tom &amp; Jerry &lt;3 &quot;x&quot; &#39;y&#39; &#x41;')).toBe(
      'Tom & Jerry <3 "x" \'y\' A',
    );
    expect(decodeEntities('&bogus; &#0; &#xD800;')).toBe('&bogus; &#0; &#xD800;');
  });
});

describe('extractTitle', () => {
  it('prefers og:title over <title>', () => {
    const html = '<head><title>Plain</title><meta property="og:title" content="Open Graph"></head>';
    expect(extractTitle(html)).toBe('Open Graph');
  });
  it('handles attribute order, quotes and name=', () => {
    expect(extractTitle("<meta content='A &amp; B' name='og:title'>")).toBe('A & B');
  });
  it('falls back to <title>, collapses whitespace and trims', () => {
    expect(extractTitle('<TITLE lang="en">\n  Hello\n   world &nbsp;\n</TITLE>')).toBe(
      'Hello world',
    );
  });
  it('skips an empty og:title and returns null when nothing is there', () => {
    expect(extractTitle('<meta property="og:title" content=""><title>Real</title>')).toBe('Real');
    expect(extractTitle('<p>no title</p>')).toBeNull();
    expect(extractTitle('<title>   </title>')).toBeNull();
  });
  it('trims to 300 characters', () => {
    expect(extractTitle(`<title>${'x'.repeat(500)}</title>`)).toHaveLength(300);
  });
});
