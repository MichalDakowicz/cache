import { describe, expect, it } from 'vitest';
// The function folders are deployed as-is, so their pure helpers stay there and are tested from here.
import {
  decodeEntities,
  decodeHtml,
  extractTitle,
  isHtmlType,
  sniffCharset,
} from '../../../supabase/functions/_shared/html';
import {
  isBlockedHostname,
  isBlockedIp,
  parseHttpUrl,
} from '../../../supabase/functions/_shared/ssrf';
import { isKnownRow } from '../../../supabase/functions/link-title/lib';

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

describe('canonical url key', () => {
  it('returns exactly new URL(input).href', () => {
    expect(parseHttpUrl('https://example.com')?.href).toBe('https://example.com/');
    expect(parseHttpUrl('HTTPS://Example.COM:443/A?b#c')?.href).toBe(
      new URL('HTTPS://Example.COM:443/A?b#c').href,
    );
  });
});

describe('more blocked ranges', () => {
  it('blocks benchmarking, documentation, reserved and special-purpose v4', () => {
    for (const ip of [
      '198.18.0.1',
      '198.19.255.255',
      '192.0.0.1',
      '192.0.2.5',
      '198.51.100.7',
      '203.0.113.9',
      '240.0.0.1',
      '255.255.255.255',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    for (const ip of ['198.17.0.1', '198.20.0.1', '192.0.1.1', '203.0.114.1']) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });
  it('blocks 6to4 with a private v4, Teredo, site-local, documentation and mapped/NAT64', () => {
    for (const ip of [
      '2002:7f00:1::',
      '2002:0a00:0001::1',
      '2001::1',
      '2001:0:4136:e378:8000:63bf:3fff:fdd2',
      'fec0::1',
      'feff::1',
      '2001:db8::1',
      '::ffff:0:0',
      '::ffff:192.168.1.1',
      '64:ff9b::7f00:1',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    expect(isBlockedIp('2002:0808:0808::1')).toBe(false);
    expect(isBlockedIp('64:ff9b::808:808')).toBe(false);
    expect(isBlockedIp('2001:4860:4860::8888')).toBe(false);
  });
});

describe('sniffCharset and decodeHtml', () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  it('prefers the header, then meta charset, then http-equiv, then utf-8', () => {
    expect(sniffCharset('text/html; charset=ISO-8859-2', bytes('<meta charset="utf-8">'))).toBe(
      'iso-8859-2',
    );
    expect(sniffCharset('text/html', bytes('<meta charset=windows-1250>'))).toBe('windows-1250');
    expect(
      sniffCharset(
        'text/html',
        bytes('<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">'),
      ),
    ).toBe('windows-1252');
    expect(sniffCharset('text/html', bytes('<title>x</title>'))).toBe('utf-8');
    expect(sniffCharset('text/html; charset=nonsense', bytes('<p>'))).toBe('utf-8');
  });
  it('ignores a meta tag after the first 1 KB', () => {
    expect(
      sniffCharset('text/html', bytes(`${' '.repeat(1100)}<meta charset="windows-1250">`)),
    ).toBe('utf-8');
  });
  it('decodes legacy encodings', () => {
    expect(decodeHtml(Uint8Array.from([0x9c, 0x9f]), 'text/html; charset=windows-1250')).toBe('śź');
    expect(decodeHtml(Uint8Array.from([0xb1, 0xe6]), 'text/html; charset=iso-8859-2')).toBe('ąć');
    expect(decodeHtml(Uint8Array.from([0xe9]), 'text/html; charset=windows-1252')).toBe('é');
    expect(decodeHtml(bytes('Zażółć'), 'text/html')).toBe('Zażółć');
  });
});

describe('isHtmlType and isKnownRow', () => {
  it('accepts html and xhtml only', () => {
    expect(isHtmlType('text/html; charset=utf-8')).toBe(true);
    expect(isHtmlType('application/xhtml+xml')).toBe(true);
    expect(isHtmlType('application/pdf')).toBe(false);
    expect(isHtmlType('')).toBe(false);
  });
  it('keeps titles forever and null titles for 7 days', () => {
    const now = Date.parse('2026-11-11T00:00:00Z');
    const day = 86400000;
    const at = (d: number) => new Date(now - d * day).toISOString();
    expect(isKnownRow({ title: 'T', fetched_at: at(400) }, now)).toBe(true);
    expect(isKnownRow({ title: null, fetched_at: at(6) }, now)).toBe(true);
    expect(isKnownRow({ title: null, fetched_at: at(8) }, now)).toBe(false);
    expect(isKnownRow({ title: null }, now)).toBe(false);
    expect(isKnownRow(null, now)).toBe(false);
  });
});
