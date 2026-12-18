import {
  COLLECTION_COLORS,
  DEFAULT_SETTINGS,
  type Collection,
  type LinkHealth,
  type LinkShelfData,
  type LinkShelfSettings,
  type SavedLink,
  type SaveLinkInput,
} from '@/types/linkshelf';
import { extractDomain, getFaviconUrl, normalizeUrl } from '@/lib/url';

export const STORAGE_KEY = 'linkshelf_data_v1';

const INITIAL_COLLECTION_TEMPLATES = [
  { name: 'Reading List', color: COLLECTION_COLORS[0].value },
  { name: 'Research', color: COLLECTION_COLORS[2].value },
  { name: 'Tools & Dev', color: COLLECTION_COLORS[1].value },
];

export function createDefaultData(): LinkShelfData {
  const now = Date.now();
  return {
    version: 1,
    links: [],
    collections: INITIAL_COLLECTION_TEMPLATES.map((tpl, idx) => ({
      id: `col_starter_${idx + 1}`,
      name: tpl.name,
      color: tpl.color,
      createdAt: now,
      updatedAt: now,
    })),
    settings: { ...DEFAULT_SETTINGS },
  };
}

function hasChromeStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined'
  );
}

let memoryFallback: LinkShelfData | null = null;

async function readRawData(): Promise<LinkShelfData> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const stored = result[STORAGE_KEY] as LinkShelfData | undefined;
    if (stored && stored.version === 1 && Array.isArray(stored.links)) {
      return {
        version: 1,
        links: stored.links,
        collections: Array.isArray(stored.collections) ? stored.collections : [],
        settings: { ...DEFAULT_SETTINGS, ...(stored.settings ?? {}) },
      };
    }
    const fresh = createDefaultData();
    await chrome.storage.local.set({ [STORAGE_KEY]: fresh });
    return fresh;
  }

  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as LinkShelfData;
        if (parsed && parsed.version === 1 && Array.isArray(parsed.links)) {
          return {
            version: 1,
            links: parsed.links,
            collections: Array.isArray(parsed.collections) ? parsed.collections : [],
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
          };
        }
      } catch {
        // Ignore corrupt localStorage fallback
      }
    }
    const fresh = createDefaultData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }

  if (!memoryFallback) {
    memoryFallback = createDefaultData();
  }
  return memoryFallback;
}

async function writeRawData(data: LinkShelfData): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEY]: data });
    return;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return;
  }
  memoryFallback = data;
}

// Serialize mutations to avoid lost updates during concurrent writes
let writeQueue: Promise<unknown> = Promise.resolve();

function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

export async function getShelfData(): Promise<LinkShelfData> {
  return readRawData();
}

export async function findDuplicateByUrl(url: string): Promise<SavedLink | undefined> {
  const data = await readRawData();
  const norm = normalizeUrl(url, data.settings);
  return data.links.find((link) => link.normalizedUrl === norm);
}

export interface SaveLinkResult {
  link: SavedLink;
  wasDuplicate: boolean;
  updatedExisting: boolean;
}

export async function saveLink(
  input: SaveLinkInput,
  options: { updateIfDuplicate?: boolean; allowDuplicate?: boolean } = {}
): Promise<SaveLinkResult> {
  return serialized(async () => {
    const data = await readRawData();
    const now = Date.now();
    const normalizedUrl = normalizeUrl(input.url, data.settings);
    const existingIdx = data.links.findIndex((l) => l.normalizedUrl === normalizedUrl);

    const cleanTags = Array.from(
      new Set(
        (input.tags ?? [])
          .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
          .filter(Boolean)
      )
    );

    if (existingIdx !== -1 && !options.allowDuplicate) {
      const existing = data.links[existingIdx];
      if (options.updateIfDuplicate) {
        const updated: SavedLink = {
          ...existing,
          title: input.title.trim() || existing.title,
          note: input.note !== undefined ? input.note : existing.note,
          collectionId:
            input.collectionId !== undefined ? input.collectionId : existing.collectionId,
          tags: input.tags !== undefined ? cleanTags : existing.tags,
          isFavourite:
            input.isFavourite !== undefined ? input.isFavourite : existing.isFavourite,
          faviconUrl: input.faviconUrl ?? existing.faviconUrl ?? getFaviconUrl(input.url),
          updatedAt: now,
        };
        data.links[existingIdx] = updated;
        await writeRawData(data);
        return { link: updated, wasDuplicate: true, updatedExisting: true };
      }

      return { link: existing, wasDuplicate: true, updatedExisting: false };
    }

    const created: SavedLink = {
      id: crypto.randomUUID(),
      url: input.url.trim(),
      normalizedUrl,
      domain: extractDomain(input.url),
      title: input.title.trim() || input.url.trim(),
      note: (input.note ?? '').trim(),
      collectionId:
        input.collectionId !== undefined
          ? input.collectionId
          : data.settings.defaultCollectionId,
      tags: cleanTags,
      isFavourite: Boolean(input.isFavourite),
      faviconUrl: input.faviconUrl ?? getFaviconUrl(input.url),
      createdAt: now,
      updatedAt: now,
      health: { status: 'unchecked' },
    };

    data.links = [created, ...data.links];
    await writeRawData(data);
    return { link: created, wasDuplicate: existingIdx !== -1, updatedExisting: false };
  });
}

export async function updateLink(
  id: string,
  patch: Partial<
    Pick<SavedLink, 'url' | 'title' | 'note' | 'collectionId' | 'tags' | 'isFavourite' | 'health'>
  >
): Promise<SavedLink | null> {
  return serialized(async () => {
    const data = await readRawData();
    const idx = data.links.findIndex((l) => l.id === id);
    if (idx === -1) return null;

    const current = data.links[idx];
    const nextUrl = patch.url !== undefined ? patch.url.trim() : current.url;
    const urlChanged = nextUrl !== current.url;

    const cleanTags =
      patch.tags !== undefined
        ? Array.from(
            new Set(
              patch.tags
                .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
                .filter(Boolean)
            )
          )
        : current.tags;

    const updated: SavedLink = {
      ...current,
      ...patch,
      url: nextUrl,
      normalizedUrl: urlChanged ? normalizeUrl(nextUrl, data.settings) : current.normalizedUrl,
      domain: urlChanged ? extractDomain(nextUrl) : current.domain,
      faviconUrl: urlChanged ? getFaviconUrl(nextUrl) : current.faviconUrl,
      title: patch.title !== undefined ? patch.title.trim() || nextUrl : current.title,
      note: patch.note !== undefined ? patch.note : current.note,
      tags: cleanTags,
      health: patch.health ?? (urlChanged ? { status: 'unchecked' } : current.health),
      updatedAt: Date.now(),
    };

    data.links[idx] = updated;
    await writeRawData(data);
    return updated;
  });
}

export async function updateLinksHealthBatch(
  updates: Array<{ id: string; health: LinkHealth }>
): Promise<void> {
  if (updates.length === 0) return;
  return serialized(async () => {
    const data = await readRawData();
    const map = new Map(updates.map((u) => [u.id, u.health]));
    data.links = data.links.map((link) => {
      const nextHealth = map.get(link.id);
      return nextHealth ? { ...link, health: nextHealth } : link;
    });
    await writeRawData(data);
  });
}

export async function deleteLink(id: string): Promise<SavedLink | null> {
  return serialized(async () => {
    const data = await readRawData();
    const target = data.links.find((l) => l.id === id) ?? null;
    if (!target) return null;
    data.links = data.links.filter((l) => l.id !== id);
    await writeRawData(data);
    return target;
  });
}

export async function deleteLinksMany(ids: string[]): Promise<number> {
  const idSet = new Set(ids);
  return serialized(async () => {
    const data = await readRawData();
    const before = data.links.length;
    data.links = data.links.filter((l) => !idSet.has(l.id));
    await writeRawData(data);
    return before - data.links.length;
  });
}

export async function restoreLink(link: SavedLink): Promise<void> {
  return serialized(async () => {
    const data = await readRawData();
    if (data.links.some((l) => l.id === link.id)) return;
    data.links = [link, ...data.links].sort((a, b) => b.createdAt - a.createdAt);
    await writeRawData(data);
  });
}

export async function createCollection(input: {
  name: string;
  description?: string;
  color?: string;
}): Promise<Collection> {
  return serialized(async () => {
    const data = await readRawData();
    const now = Date.now();
    const collection: Collection = {
      id: `col_${crypto.randomUUID().slice(0, 8)}`,
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      color:
        input.color ?? COLLECTION_COLORS[data.collections.length % COLLECTION_COLORS.length].value,
      createdAt: now,
      updatedAt: now,
    };
    data.collections = [...data.collections, collection];
    await writeRawData(data);
    return collection;
  });
}

export async function updateCollection(
  id: string,
  patch: Partial<Pick<Collection, 'name' | 'description' | 'color'>>
): Promise<Collection | null> {
  return serialized(async () => {
    const data = await readRawData();
    const idx = data.collections.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const current = data.collections[idx];
    const updated: Collection = {
      ...current,
      name: patch.name !== undefined ? patch.name.trim() || current.name : current.name,
      description:
        patch.description !== undefined ? patch.description.trim() || undefined : current.description,
      color: patch.color ?? current.color,
      updatedAt: Date.now(),
    };
    data.collections[idx] = updated;
    await writeRawData(data);
    return updated;
  });
}

export async function deleteCollection(
  id: string,
  mode: 'move_to_unsorted' | 'delete_links' = 'move_to_unsorted'
): Promise<void> {
  return serialized(async () => {
    const data = await readRawData();
    data.collections = data.collections.filter((c) => c.id !== id);
    if (mode === 'delete_links') {
      data.links = data.links.filter((l) => l.collectionId !== id);
    } else {
      data.links = data.links.map((l) =>
        l.collectionId === id ? { ...l, collectionId: null, updatedAt: Date.now() } : l
      );
    }
    if (data.settings.defaultCollectionId === id) {
      data.settings.defaultCollectionId = null;
    }
    await writeRawData(data);
  });
}

export async function updateSettings(
  patch: Partial<LinkShelfSettings>
): Promise<LinkShelfSettings> {
  return serialized(async () => {
    const data = await readRawData();
    const nextSettings: LinkShelfSettings = { ...data.settings, ...patch };
    const normalizationChanged =
      patch.stripTrackingParams !== undefined ||
      patch.ignoreTrailingSlash !== undefined ||
      patch.ignoreUrlHash !== undefined;

    data.settings = nextSettings;
    if (normalizationChanged) {
      data.links = data.links.map((link) => ({
        ...link,
        normalizedUrl: normalizeUrl(link.url, nextSettings),
      }));
    }
    await writeRawData(data);
    return nextSettings;
  });
}

export interface ImportSummary {
  addedLinks: number;
  skippedDuplicates: number;
  addedCollections: number;
}

export async function importShelfPayload(
  payload: {
    collections: Collection[];
    links: SavedLink[];
    settings?: Partial<LinkShelfSettings>;
  },
  options: { skipDuplicates?: boolean; replaceAll?: boolean } = { skipDuplicates: true }
): Promise<ImportSummary> {
  return serialized(async () => {
    const data = options.replaceAll ? createDefaultData() : await readRawData();
    if (options.replaceAll) {
      data.collections = [];
      data.links = [];
    }

    if (payload.settings) {
      data.settings = { ...data.settings, ...payload.settings };
    }

    // Map incoming collection IDs to existing collections by name or ID
    const colIdRemap = new Map<string, string>();
    let addedCollections = 0;

    for (const incomingCol of payload.collections) {
      const existingById = data.collections.find((c) => c.id === incomingCol.id);
      if (existingById) {
        colIdRemap.set(incomingCol.id, existingById.id);
        continue;
      }
      const existingByName = data.collections.find(
        (c) => c.name.toLowerCase() === incomingCol.name.toLowerCase()
      );
      if (existingByName) {
        colIdRemap.set(incomingCol.id, existingByName.id);
        continue;
      }
      data.collections.push(incomingCol);
      colIdRemap.set(incomingCol.id, incomingCol.id);
      addedCollections += 1;
    }

    const existingNormalized = new Set(data.links.map((l) => l.normalizedUrl));
    let addedLinks = 0;
    let skippedDuplicates = 0;

    for (const incomingLink of payload.links) {
      const norm = normalizeUrl(incomingLink.url, data.settings);
      if (options.skipDuplicates !== false && existingNormalized.has(norm)) {
        skippedDuplicates += 1;
        continue;
      }

      const mappedColId =
        incomingLink.collectionId && colIdRemap.has(incomingLink.collectionId)
          ? colIdRemap.get(incomingLink.collectionId)!
          : null;

      const linkToAdd: SavedLink = {
        ...incomingLink,
        id: data.links.some((l) => l.id === incomingLink.id)
          ? crypto.randomUUID()
          : incomingLink.id,
        normalizedUrl: norm,
        collectionId: mappedColId,
      };

      data.links.push(linkToAdd);
      existingNormalized.add(norm);
      addedLinks += 1;
    }

    data.links.sort((a, b) => b.createdAt - a.createdAt);
    await writeRawData(data);

    return {
      addedLinks,
      skippedDuplicates,
      addedCollections,
    };
  });
}

export async function clearAllShelfData(): Promise<void> {
  return serialized(async () => {
    const fresh = createDefaultData();
    await writeRawData(fresh);
  });
}

export function subscribeShelfChanges(callback: (data: LinkShelfData) => void): () => void {
  if (!hasChromeStorage() || !chrome.storage.onChanged) {
    return () => {};
  }

  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string
  ) => {
    if (areaName === 'local' && changes[STORAGE_KEY]) {
      const next = changes[STORAGE_KEY].newValue as LinkShelfData | undefined;
      if (next && next.version === 1) {
        callback({
          version: 1,
          links: Array.isArray(next.links) ? next.links : [],
          collections: Array.isArray(next.collections) ? next.collections : [],
          settings: { ...DEFAULT_SETTINGS, ...(next.settings ?? {}) },
        });
      }
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

export function resetMemoryFallbackForTest(): void {
  memoryFallback = null;
}
