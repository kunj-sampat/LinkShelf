import type { DuplicateGroup, LinkFilter, SavedLink } from '@/types/linkshelf';

/**
 * Scores and filters saved links across title, URL, personal note, and tags.
 */
export function filterAndSortLinks(links: SavedLink[], filter: LinkFilter): SavedLink[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  const tokens = query ? query.split(/\s+/).filter(Boolean) : [];

  const filtered = links.filter((link) => {
    if (filter.favouritesOnly && !link.isFavourite) {
      return false;
    }

    if (filter.collectionId && filter.collectionId !== 'all') {
      if (filter.collectionId === 'unsorted') {
        if (link.collectionId !== null) return false;
      } else if (link.collectionId !== filter.collectionId) {
        return false;
      }
    }

    if (filter.tag) {
      const targetTag = filter.tag.toLowerCase();
      if (!link.tags.some((t) => t.toLowerCase() === targetTag)) {
        return false;
      }
    }

    if (filter.healthStatus && filter.healthStatus !== 'all') {
      if (filter.healthStatus === 'issues') {
        if (link.health.status !== 'broken' && link.health.status !== 'restricted') {
          return false;
        }
      } else if (link.health.status !== filter.healthStatus) {
        return false;
      }
    }

    if (tokens.length > 0) {
      const haystack = [
        link.title,
        link.url,
        link.domain,
        link.note,
        ...link.tags,
      ]
        .join(' ')
        .toLowerCase();

      for (const token of tokens) {
        if (!haystack.includes(token)) {
          return false;
        }
      }
    }

    return true;
  });

  const sortBy = filter.sortBy ?? 'newest';
  const sorted = [...filtered];

  if (tokens.length > 0 && sortBy === 'newest') {
    // Boost exact title/tag matches when actively searching
    sorted.sort((a, b) => {
      const scoreDiff = scoreMatch(b, tokens) - scoreMatch(a, tokens);
      if (scoreDiff !== 0) return scoreDiff;
      return b.createdAt - a.createdAt;
    });
    return sorted;
  }

  sorted.sort((a, b) => {
    switch (sortBy) {
      case 'oldest':
        return a.createdAt - b.createdAt;
      case 'updated':
        return b.updatedAt - a.updatedAt;
      case 'title':
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      case 'newest':
      default:
        return b.createdAt - a.createdAt;
    }
  });

  return sorted;
}

function scoreMatch(link: SavedLink, tokens: string[]): number {
  let score = 0;
  const titleLower = link.title.toLowerCase();
  const noteLower = link.note.toLowerCase();
  const urlLower = link.url.toLowerCase();
  const tagsLower = link.tags.map((t) => t.toLowerCase());

  for (const token of tokens) {
    if (titleLower.includes(token)) score += 4;
    if (tagsLower.some((t) => t.includes(token))) score += 3;
    if (noteLower.includes(token)) score += 2;
    if (urlLower.includes(token)) score += 1;
  }
  return score;
}

export function findDuplicateGroups(links: SavedLink[]): DuplicateGroup[] {
  const byNormalized = new Map<string, SavedLink[]>();

  for (const link of links) {
    const existing = byNormalized.get(link.normalizedUrl) ?? [];
    existing.push(link);
    byNormalized.set(link.normalizedUrl, existing);
  }

  const groups: DuplicateGroup[] = [];
  for (const [normalizedUrl, groupLinks] of byNormalized.entries()) {
    if (groupLinks.length > 1) {
      groups.push({
        normalizedUrl,
        links: [...groupLinks].sort((a, b) => b.createdAt - a.createdAt),
      });
    }
  }

  return groups;
}

export function collectAllTags(links: SavedLink[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const link of links) {
    for (const tag of link.tags) {
      const clean = tag.trim().toLowerCase();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
