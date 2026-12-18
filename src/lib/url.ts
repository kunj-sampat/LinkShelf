import { DEFAULT_SETTINGS, type LinkShelfSettings } from '@/types/linkshelf';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'ref',
  'ref_src',
  'ref_url',
  's',
  'si',
  'spm',
  '_hsenc',
  '_hsmi',
]);

/**
 * Normalizes a URL for reliable duplicate detection while keeping
 * meaningful query parameters intact.
 */
export function normalizeUrl(
  rawUrl: string,
  settings: Partial<LinkShelfSettings> = DEFAULT_SETTINGS
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const opts = { ...DEFAULT_SETTINGS, ...settings };

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();

    // Only normalize http/https URLs in full detail
    if (protocol !== 'http:' && protocol !== 'https:') {
      return trimmed.toLowerCase();
    }

    let hostname = parsed.hostname.toLowerCase();
    if (hostname.startsWith('www.')) {
      hostname = hostname.slice(4);
    }

    // Remove default ports
    let port = parsed.port;
    if ((protocol === 'http:' && port === '80') || (protocol === 'https:' && port === '443')) {
      port = '';
    }

    let pathname = parsed.pathname || '/';
    if (opts.ignoreTrailingSlash && pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }

    const searchParams = new URLSearchParams(parsed.search);
    if (opts.stripTrackingParams) {
      for (const key of Array.from(searchParams.keys())) {
        const lower = key.toLowerCase();
        if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) {
          searchParams.delete(key);
        }
      }
    }

    // Sort query params deterministically
    const entries = Array.from(searchParams.entries()).sort(([a], [b]) => a.localeCompare(b));
    const sortedSearch = new URLSearchParams(entries).toString();

    const hash = opts.ignoreUrlHash ? '' : parsed.hash;
    const hostWithPort = port ? `${hostname}:${port}` : hostname;

    return `${protocol}//${hostWithPort}${pathname}${sortedSearch ? `?${sortedSearch}` : ''}${hash}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return parsed.protocol.replace(':', '');
    }
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return 'unknown';
  }
}

export function isCheckableHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidUserUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:', 'file:', 'ftp:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function ensureHttpProtocol(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function getFaviconUrl(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.getURL) {
      const faviconEndpoint = new URL(chrome.runtime.getURL('/_favicon/'));
      faviconEndpoint.searchParams.set('pageUrl', rawUrl);
      faviconEndpoint.searchParams.set('size', '32');
      return faviconEndpoint.toString();
    }
    return `${parsed.origin}/favicon.ico`;
  } catch {
    return undefined;
  }
}

export function parseTagInput(raw: string): string[] {
  const parts = raw
    .split(',')
    .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(parts));
}
