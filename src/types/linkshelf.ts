export type LinkHealthStatus =
  | 'unchecked'
  | 'healthy'
  | 'broken'
  | 'restricted'
  | 'skipped';

export interface LinkHealth {
  status: LinkHealthStatus;
  statusCode?: number;
  checkedAt?: number;
  error?: string;
}

export interface SavedLink {
  id: string;
  url: string;
  normalizedUrl: string;
  domain: string;
  title: string;
  note: string;
  collectionId: string | null;
  tags: string[];
  isFavourite: boolean;
  faviconUrl?: string;
  createdAt: number;
  updatedAt: number;
  health: LinkHealth;
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface LinkShelfSettings {
  stripTrackingParams: boolean;
  ignoreTrailingSlash: boolean;
  ignoreUrlHash: boolean;
  showBadgeOnSavedTab: boolean;
  defaultCollectionId: string | null;
}

export interface LinkShelfData {
  version: 1;
  links: SavedLink[];
  collections: Collection[];
  settings: LinkShelfSettings;
}

export type SortOption = 'newest' | 'oldest' | 'updated' | 'title';

export interface LinkFilter {
  query?: string;
  collectionId?: string | 'all' | 'unsorted';
  tag?: string | null;
  favouritesOnly?: boolean;
  healthStatus?: LinkHealthStatus | 'all' | 'issues';
  sortBy?: SortOption;
}

export interface DuplicateGroup {
  normalizedUrl: string;
  links: SavedLink[];
}

export interface SaveLinkInput {
  url: string;
  title: string;
  note?: string;
  collectionId?: string | null;
  tags?: string[];
  isFavourite?: boolean;
  faviconUrl?: string;
}

export const COLLECTION_COLORS = [
  { name: 'Forest', value: '#1B4332' },
  { name: 'Moss', value: '#40916C' },
  { name: 'Sage', value: '#52796F' },
  { name: 'Charcoal', value: '#343A40' },
  { name: 'Ochre', value: '#9C6644' },
  { name: 'Amber', value: '#B45309' },
  { name: 'Slate', value: '#475569' },
  { name: 'Plum', value: '#6D4C5D' },
] as const;

export const DEFAULT_SETTINGS: LinkShelfSettings = {
  stripTrackingParams: true,
  ignoreTrailingSlash: true,
  ignoreUrlHash: false,
  showBadgeOnSavedTab: true,
  defaultCollectionId: null,
};
