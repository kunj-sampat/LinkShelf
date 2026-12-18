import {
  COLLECTION_COLORS,
  DEFAULT_SETTINGS,
  type Collection,
  type LinkShelfData,
  type LinkShelfSettings,
  type SavedLink,
} from '@/types/linkshelf';
import { extractDomain, getFaviconUrl, normalizeUrl } from '@/lib/url';

export interface ExportBundle {
  app: 'LinkShelf';
  exportedAt: string;
  version: 1;
  collections: Collection[];
  links: SavedLink[];
  settings: LinkShelfSettings;
}

export function exportAsJson(data: LinkShelfData): string {
  const bundle: ExportBundle = {
    app: 'LinkShelf',
    exportedAt: new Date().toISOString(),
    version: 1,
    collections: data.collections,
    links: data.links,
    settings: data.settings,
  };
  return JSON.stringify(bundle, null, 2);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports links and collections as a standard Netscape Bookmark HTML file
 * compatible with Chrome, Firefox, Safari, and Pinboard.
 */
export function exportAsBookmarksHtml(data: LinkShelfData): string {
  const byCollection = new Map<string | null, SavedLink[]>();
  for (const link of data.links) {
    const key = link.collectionId ?? null;
    const list = byCollection.get(key) ?? [];
    list.push(link);
    byCollection.set(key, list);
  }

  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>LinkShelf Bookmarks</TITLE>',
    '<H1>LinkShelf</H1>',
    '<DL><p>',
  ];

  const renderLink = (link: SavedLink, indent: string) => {
    const addDate = Math.floor(link.createdAt / 1000);
    const tagsAttr = link.tags.length > 0 ? ` TAGS="${escapeHtml(link.tags.join(','))}"` : '';
    const favAttr = link.isFavourite ? ' FAVOURITE="true"' : '';
    lines.push(
      `${indent}<DT><A HREF="${escapeHtml(link.url)}" ADD_DATE="${addDate}"${tagsAttr}${favAttr}>${escapeHtml(link.title || link.url)}</A>`
    );
    if (link.note.trim()) {
      lines.push(`${indent}<DD>${escapeHtml(link.note.trim())}`);
    }
  };

  for (const col of data.collections) {
    const colLinks = byCollection.get(col.id) ?? [];
    const addDate = Math.floor(col.createdAt / 1000);
    lines.push(`  <DT><H3 ADD_DATE="${addDate}">${escapeHtml(col.name)}</H3>`);
    lines.push('  <DL><p>');
    for (const link of colLinks) {
      renderLink(link, '    ');
    }
    lines.push('  </DL><p>');
  }

  const unsorted = byCollection.get(null) ?? [];
  if (unsorted.length > 0) {
    lines.push('  <DT><H3>Unsorted</H3>');
    lines.push('  <DL><p>');
    for (const link of unsorted) {
      renderLink(link, '    ');
    }
    lines.push('  </DL><p>');
  }

  lines.push('</DL><p>');
  return lines.join('\n');
}

export interface ParsedImportPayload {
  collections: Collection[];
  links: SavedLink[];
  settings?: Partial<LinkShelfSettings>;
}

export function parseJsonImport(
  rawJson: string,
  settings: LinkShelfSettings = DEFAULT_SETTINGS
): ParsedImportPayload {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON structure.');
  }

  const rawCollections = Array.isArray(parsed.collections) ? parsed.collections : [];
  const rawLinks = Array.isArray(parsed.links) ? parsed.links : [];

  const collections: Collection[] = [];
  const validCollectionIds = new Set<string>();

  for (const item of rawCollections) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!name) continue;
    const id = typeof rec.id === 'string' && rec.id ? rec.id : crypto.randomUUID();
    const color =
      typeof rec.color === 'string' && rec.color
        ? rec.color
        : COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length].value;
    const now = Date.now();
    collections.push({
      id,
      name,
      description: typeof rec.description === 'string' ? rec.description : undefined,
      color,
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : now,
      updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : now,
    });
    validCollectionIds.add(id);
  }

  const links: SavedLink[] = [];
  const now = Date.now();
  for (const item of rawLinks) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (!url) continue;

    const tags = Array.isArray(rec.tags)
      ? Array.from(
          new Set(
            rec.tags
              .filter((t): t is string => typeof t === 'string')
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean)
          )
        )
      : [];

    const collectionId =
      typeof rec.collectionId === 'string' && validCollectionIds.has(rec.collectionId)
        ? rec.collectionId
        : null;

    const healthRaw =
      rec.health && typeof rec.health === 'object'
        ? (rec.health as Record<string, unknown>)
        : undefined;

    links.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id : crypto.randomUUID(),
      url,
      normalizedUrl: normalizeUrl(url, settings),
      domain: extractDomain(url),
      title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : url,
      note: typeof rec.note === 'string' ? rec.note : '',
      collectionId,
      tags,
      isFavourite: Boolean(rec.isFavourite),
      faviconUrl:
        typeof rec.faviconUrl === 'string' && rec.faviconUrl
          ? rec.faviconUrl
          : getFaviconUrl(url),
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : now,
      updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : now,
      health: {
        status:
          healthRaw &&
          typeof healthRaw.status === 'string' &&
          ['unchecked', 'healthy', 'broken', 'restricted', 'skipped'].includes(healthRaw.status)
            ? (healthRaw.status as SavedLink['health']['status'])
            : 'unchecked',
        statusCode:
          healthRaw && typeof healthRaw.statusCode === 'number'
            ? healthRaw.statusCode
            : undefined,
        checkedAt:
          healthRaw && typeof healthRaw.checkedAt === 'number' ? healthRaw.checkedAt : undefined,
        error: healthRaw && typeof healthRaw.error === 'string' ? healthRaw.error : undefined,
      },
    });
  }

  return {
    collections,
    links,
    settings:
      parsed.settings && typeof parsed.settings === 'object'
        ? (parsed.settings as Partial<LinkShelfSettings>)
        : undefined,
  };
}

/**
 * Parses standard Netscape Bookmark HTML files exported by Chrome, Firefox, etc.
 */
export function parseBookmarksHtmlImport(
  html: string,
  settings: LinkShelfSettings = DEFAULT_SETTINGS
): ParsedImportPayload {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const collections: Collection[] = [];
  const collectionByName = new Map<string, Collection>();
  const links: SavedLink[] = [];
  const now = Date.now();

  const getOrCreateCollection = (folderName: string | null): string | null => {
    if (!folderName) return null;
    const clean = folderName.trim();
    if (!clean || clean.toLowerCase() === 'unsorted' || clean.toLowerCase() === 'bookmarks bar' || clean.toLowerCase() === 'bookmarks menu') {
      return null;
    }
    const key = clean.toLowerCase();
    const existing = collectionByName.get(key);
    if (existing) return existing.id;

    const col: Collection = {
      id: crypto.randomUUID(),
      name: clean,
      color: COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length].value,
      createdAt: now,
      updatedAt: now,
    };
    collections.push(col);
    collectionByName.set(key, col);
    return col.id;
  };

  const walkDl = (dlElement: Element, currentFolder: string | null) => {
    const children = Array.from(dlElement.children);
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      if (el.tagName === 'DT') {
        const heading = el.querySelector(':scope > H3');
        const anchor = el.querySelector(':scope > A');

        if (heading) {
          const folderName = heading.textContent?.trim() || null;
          // Nested DL can live inside DT or immediately after DT
          const nestedDl =
            el.querySelector(':scope > DL') ??
            (children[i + 1]?.tagName === 'DL' ? children[i + 1] : null);
          if (nestedDl) {
            walkDl(nestedDl, folderName);
          }
        } else if (anchor) {
          const href = anchor.getAttribute('href')?.trim() ?? '';
          if (!href || href.startsWith('javascript:')) continue;

          const title = anchor.textContent?.trim() || href;
          const addDateRaw = anchor.getAttribute('add_date');
          const addDate = addDateRaw ? Number(addDateRaw) * 1000 : now;
          const createdAt = Number.isFinite(addDate) && addDate > 0 ? addDate : now;

          const rawTags = anchor.getAttribute('tags') ?? '';
          const tags = rawTags
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);

          const isFavourite = anchor.getAttribute('favourite') === 'true';

          // Check for <DD> note inside DT or as next sibling
          let note = '';
          const ddInside = el.querySelector(':scope > DD');
          if (ddInside?.textContent) {
            note = ddInside.textContent.trim();
          } else if (children[i + 1]?.tagName === 'DD') {
            note = children[i + 1].textContent?.trim() ?? '';
          }

          links.push({
            id: crypto.randomUUID(),
            url: href,
            normalizedUrl: normalizeUrl(href, settings),
            domain: extractDomain(href),
            title,
            note,
            collectionId: getOrCreateCollection(currentFolder),
            tags: Array.from(new Set(tags)),
            isFavourite,
            faviconUrl: getFaviconUrl(href),
            createdAt,
            updatedAt: createdAt,
            health: { status: 'unchecked' },
          });
        }
      } else if (el.tagName === 'DL') {
        walkDl(el, currentFolder);
      }
    }
  };

  const rootDl = doc.querySelector('DL');
  if (rootDl) {
    walkDl(rootDl, null);
  } else {
    // Fallback: grab all anchors
    const anchors = Array.from(doc.querySelectorAll('a[href]'));
    for (const anchor of anchors) {
      const href = anchor.getAttribute('href')?.trim() ?? '';
      if (!href || href.startsWith('javascript:')) continue;
      links.push({
        id: crypto.randomUUID(),
        url: href,
        normalizedUrl: normalizeUrl(href, settings),
        domain: extractDomain(href),
        title: anchor.textContent?.trim() || href,
        note: '',
        collectionId: null,
        tags: [],
        isFavourite: false,
        faviconUrl: getFaviconUrl(href),
        createdAt: now,
        updatedAt: now,
        health: { status: 'unchecked' },
      });
    }
  }

  return { collections, links };
}

export interface BookmarkTreeNodeLike {
  title: string;
  url?: string;
  dateAdded?: number;
  children?: BookmarkTreeNodeLike[];
}

const CHROME_ROOT_FOLDER_NAMES = new Set([
  '',
  'bookmarks bar',
  'bookmarks menu',
  'other bookmarks',
  'mobile bookmarks',
]);

/**
 * Converts Chrome's `chrome.bookmarks.getTree()` structure into LinkShelf
 * collections and saved links.
 */
export function parseChromeBookmarksTree(
  nodes: BookmarkTreeNodeLike[],
  settings: LinkShelfSettings = DEFAULT_SETTINGS
): ParsedImportPayload {
  const collections: Collection[] = [];
  const collectionByName = new Map<string, Collection>();
  const links: SavedLink[] = [];
  const now = Date.now();

  const getOrCreateCollection = (folderName: string | null): string | null => {
    if (!folderName) return null;
    const clean = folderName.trim();
    if (!clean || CHROME_ROOT_FOLDER_NAMES.has(clean.toLowerCase())) {
      return null;
    }
    const key = clean.toLowerCase();
    const existing = collectionByName.get(key);
    if (existing) return existing.id;

    const col: Collection = {
      id: crypto.randomUUID(),
      name: clean,
      color: COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length].value,
      createdAt: now,
      updatedAt: now,
    };
    collections.push(col);
    collectionByName.set(key, col);
    return col.id;
  };

  const walk = (node: BookmarkTreeNodeLike, currentFolder: string | null) => {
    if (node.url) {
      const href = node.url.trim();
      if (!href || href.startsWith('javascript:')) return;
      const createdAt =
        typeof node.dateAdded === 'number' && node.dateAdded > 0 ? node.dateAdded : now;

      links.push({
        id: crypto.randomUUID(),
        url: href,
        normalizedUrl: normalizeUrl(href, settings),
        domain: extractDomain(href),
        title: node.title?.trim() || href,
        note: '',
        collectionId: getOrCreateCollection(currentFolder),
        tags: [],
        isFavourite: false,
        faviconUrl: getFaviconUrl(href),
        createdAt,
        updatedAt: createdAt,
        health: { status: 'unchecked' },
      });
      return;
    }

    const folderTitle = node.title?.trim() ?? '';
    const nextFolder = CHROME_ROOT_FOLDER_NAMES.has(folderTitle.toLowerCase())
      ? currentFolder
      : folderTitle;

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child, nextFolder);
      }
    }
  };

  for (const root of nodes) {
    walk(root, null);
  }

  return { collections, links };
}
