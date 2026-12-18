import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeUrl, extractDomain } from '@/lib/url';
import { filterAndSortLinks, findDuplicateGroups } from '@/lib/search';
import {
  createCollection,
  deleteCollection,
  deleteLink,
  getShelfData,
  importShelfPayload,
  resetMemoryFallbackForTest,
  restoreLink,
  saveLink,
  updateLink,
} from '@/lib/storage';
import {
  exportAsBookmarksHtml,
  exportAsJson,
  parseChromeBookmarksTree,
  parseJsonImport,
} from '@/lib/importExport';
import { checkLinkHealth } from '@/lib/linkChecker';
import { DEFAULT_SETTINGS } from '@/types/linkshelf';

describe('URL Normalization & Duplicate Detection', () => {
  it('strips tracking parameters, www, default ports, and trailing slashes', () => {
    const a = normalizeUrl('https://www.Example.com:443/docs/guide/?utm_source=x&ref=nav&id=42');
    const b = normalizeUrl('https://example.com/docs/guide?id=42&fbclid=123');
    expect(a).toBe('https://example.com/docs/guide?id=42');
    expect(a).toBe(b);
  });

  it('respects ignoreTrailingSlash and ignoreUrlHash settings', () => {
    const withHash = normalizeUrl('https://example.com/post/#intro', {
      ...DEFAULT_SETTINGS,
      ignoreUrlHash: false,
    });
    const ignoredHash = normalizeUrl('https://example.com/post/#intro', {
      ...DEFAULT_SETTINGS,
      ignoreUrlHash: true,
    });
    expect(withHash).toBe('https://example.com/post#intro');
    expect(ignoredHash).toBe('https://example.com/post');
  });

  it('extracts clean domain names', () => {
    expect(extractDomain('https://www.news.ycombinator.com/item?id=1')).toBe('news.ycombinator.com');
    expect(extractDomain('chrome://extensions')).toBe('chrome');
  });
});

describe('Storage CRUD, Collections & Duplicate Handling', () => {
  beforeEach(() => {
    resetMemoryFallbackForTest();
  });

  it('saves, detects duplicates, updates existing, and restores deleted links', async () => {
    const first = await saveLink({
      url: 'https://example.com/article?utm_source=newsletter',
      title: 'Deep Work Guide',
      note: 'Great framework for focus',
      tags: ['productivity', 'focus'],
      isFavourite: true,
    });
    expect(first.wasDuplicate).toBe(false);

    // Duplicate save updates existing when updateIfDuplicate: true
    const dupe = await saveLink(
      {
        url: 'https://www.example.com/article/',
        title: 'Deep Work Guide (Updated)',
        note: 'Added second insight',
        tags: ['focus', 'deep-work'],
      },
      { updateIfDuplicate: true }
    );
    expect(dupe.wasDuplicate).toBe(true);
    expect(dupe.updatedExisting).toBe(true);
    expect(dupe.link.id).toBe(first.link.id);
    expect(dupe.link.note).toBe('Added second insight');

    // Explicit updateLink call
    const edited = await updateLink(first.link.id, {
      note: 'Refined note via updateLink',
      tags: ['focus', 'craft'],
    });
    expect(edited?.note).toBe('Refined note via updateLink');
    expect(edited?.tags).toEqual(['focus', 'craft']);

    // Delete & restore
    const removed = await deleteLink(first.link.id);
    expect(removed?.id).toBe(first.link.id);
    expect((await getShelfData()).links).toHaveLength(0);

    await restoreLink(removed!);
    expect((await getShelfData()).links).toHaveLength(1);
  });

  it('manages collections and moves links to Unsorted when deleted', async () => {
    const col = await createCollection({ name: 'Systems Architecture', color: '#1B4332' });
    const saved = await saveLink({
      url: 'https://martinfowler.com/architecture/',
      title: 'Architecture Guide',
      collectionId: col.id,
    });

    await deleteCollection(col.id, 'move_to_unsorted');
    const data = await getShelfData();
    expect(data.collections.some((c) => c.id === col.id)).toBe(false);
    const link = data.links.find((l) => l.id === saved.link.id);
    expect(link?.collectionId).toBeNull();
  });
});

describe('Search, Filtering & Duplicate Grouping', () => {
  beforeEach(() => {
    resetMemoryFallbackForTest();
  });

  it('searches across title, URL, personal note, and tags', async () => {
    await saveLink({
      url: 'https://sqlite.org/wal.html',
      title: 'Write-Ahead Logging',
      note: 'Read before designing local persistence',
      tags: ['databases', 'sqlite'],
      isFavourite: true,
    });
    await saveLink({
      url: 'https://react.dev/reference',
      title: 'React Reference',
      note: 'UI hooks reference',
      tags: ['frontend'],
      isFavourite: false,
    });

    const data = await getShelfData();
    expect(filterAndSortLinks(data.links, { query: 'persistence' })).toHaveLength(1);
    expect(filterAndSortLinks(data.links, { query: 'sqlite' })).toHaveLength(1);
    expect(filterAndSortLinks(data.links, { favouritesOnly: true })).toHaveLength(1);
    expect(filterAndSortLinks(data.links, { tag: 'frontend' })).toHaveLength(1);
  });

  it('detects intentionally allowed duplicate copies', async () => {
    await saveLink({ url: 'https://example.com/a', title: 'Copy 1' });
    await saveLink({ url: 'https://example.com/a/', title: 'Copy 2' }, { allowDuplicate: true });
    const data = await getShelfData();
    const groups = findDuplicateGroups(data.links);
    expect(groups).toHaveLength(1);
    expect(groups[0].links).toHaveLength(2);
  });
});

describe('Import & Export', () => {
  beforeEach(() => {
    resetMemoryFallbackForTest();
  });

  it('round-trips JSON export and import with duplicate skipping', async () => {
    const col = await createCollection({ name: 'Essays' });
    await saveLink({
      url: 'https://paulgraham.com/greatwork.html',
      title: 'How to Do Great Work',
      note: 'Inspiring essay on craft',
      collectionId: col.id,
      tags: ['essays', 'craft'],
      isFavourite: true,
    });

    const original = await getShelfData();
    const json = exportAsJson(original);
    const html = exportAsBookmarksHtml(original);
    expect(html).toContain('How to Do Great Work');
    expect(html).toContain('Inspiring essay on craft');

    // Reset and import back
    resetMemoryFallbackForTest();
    const parsed = parseJsonImport(json);
    const summary = await importShelfPayload(parsed, { skipDuplicates: true });
    expect(summary.addedLinks).toBe(1);

    // Importing again skips duplicate
    const summary2 = await importShelfPayload(parsed, { skipDuplicates: true });
    expect(summary2.addedLinks).toBe(0);
    expect(summary2.skippedDuplicates).toBe(1);
  });

  it('converts Chrome bookmarks tree folders into collections and links', () => {
    const parsed = parseChromeBookmarksTree([
      {
        title: '',
        children: [
          {
            title: 'Bookmarks bar',
            children: [
              { title: 'Root Bookmark', url: 'https://example.com/root', dateAdded: 1700000000000 },
              {
                title: 'Design Inspo',
                children: [
                  { title: 'Type Scale', url: 'https://typescale.com/?utm_source=bm' },
                  { title: 'Ignore JS', url: 'javascript:alert(1)' },
                ],
              },
            ],
          },
        ],
      },
    ]);

    expect(parsed.collections).toHaveLength(1);
    expect(parsed.collections[0].name).toBe('Design Inspo');
    expect(parsed.links).toHaveLength(2);
    expect(parsed.links[0].collectionId).toBeNull();
    expect(parsed.links[1].collectionId).toBe(parsed.collections[0].id);
    expect(parsed.links[1].normalizedUrl).toBe('https://typescale.com/');
  });
});

describe('Link Health Checker', () => {
  it('classifies healthy, restricted, broken, and non-HTTP links accurately', async () => {
    const skipped = await checkLinkHealth('chrome://settings');
    expect(skipped.status).toBe('skipped');

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    const healthy = await checkLinkHealth('https://example.com/ok');
    expect(healthy.status).toBe('healthy');
    expect(healthy.statusCode).toBe(200);

    // 405 on HEAD falls back to GET
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));
    const fallbackHealthy = await checkLinkHealth('https://example.com/no-head');
    expect(fallbackHealthy.status).toBe('healthy');

    // 403 restricted
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    const restricted = await checkLinkHealth('https://example.com/protected');
    expect(restricted.status).toBe('restricted');
    expect(restricted.statusCode).toBe(403);

    // 404 broken
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404, statusText: 'Not Found' }));
    const broken = await checkLinkHealth('https://example.com/missing');
    expect(broken.status).toBe('broken');
    expect(broken.statusCode).toBe(404);

    vi.unstubAllGlobals();
  });
});
