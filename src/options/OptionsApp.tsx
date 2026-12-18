import * as React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  CopyCheck,
  Download,
  FileCode2,
  FileJson,
  FolderPlus,
  Hash,
  Inbox,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  Undo2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useLinkShelf } from '@/hooks/useLinkShelf';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LinkRow } from '@/components/LinkRow';
import { EditLinkDialog } from '@/components/EditLinkDialog';
import { AddLinkDialog } from '@/components/AddLinkDialog';
import { CollectionDialog } from '@/components/CollectionDialog';
import { collectAllTags, filterAndSortLinks, findDuplicateGroups } from '@/lib/search';
import {
  exportAsBookmarksHtml,
  exportAsJson,
  parseBookmarksHtmlImport,
  parseChromeBookmarksTree,
  parseJsonImport,
} from '@/lib/importExport';
import { checkLinkHealth, checkLinksBatch } from '@/lib/linkChecker';
import type {
  Collection,
  LinkHealth,
  LinkHealthStatus,
  SavedLink,
  SortOption,
} from '@/types/linkshelf';
import { formatFullDate } from '@/lib/utils';

type SectionView =
  | 'all'
  | 'recent'
  | 'favourites'
  | 'unsorted'
  | 'collection'
  | 'duplicates'
  | 'health'
  | 'backup'
  | 'settings';

function resolveInitialSection(): SectionView {
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'health') return 'health';
  if (hash === 'duplicates') return 'duplicates';
  if (hash === 'backup' || hash === 'import-export') return 'backup';
  if (hash === 'settings') return 'settings';
  if (hash === 'favourites') return 'favourites';
  return 'all';
}

export function OptionsApp() {
  const {
    data,
    loading,
    saveLink,
    updateLink,
    deleteLink,
    deleteLinksMany,
    restoreLink,
    createCollection,
    updateCollection,
    deleteCollection,
    updateSettings,
    updateHealthBatch,
    importPayload,
    clearAll,
  } = useLinkShelf();

  const [section, setSection] = React.useState<SectionView>(resolveInitialSection);
  const [selectedCollectionId, setSelectedCollectionId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState(
    () => new URLSearchParams(window.location.search).get('q') ?? ''
  );
  const [activeTag, setActiveTag] = React.useState<string | null>(null);
  const [sortBy, setSortBy] = React.useState<SortOption>('newest');
  const [healthFilter, setHealthFilter] = React.useState<LinkHealthStatus | 'all' | 'issues'>(
    'all'
  );

  // Dialogs & transient UI
  const [addLinkOpen, setAddLinkOpen] = React.useState(false);
  const [editingLink, setEditingLink] = React.useState<SavedLink | null>(null);
  const [collectionDialogOpen, setCollectionDialogOpen] = React.useState(false);
  const [editingCollection, setEditingCollection] = React.useState<Collection | null>(null);
  const [collectionToDelete, setCollectionToDelete] = React.useState<Collection | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);
  const [deletedUndo, setDeletedUndo] = React.useState<SavedLink | null>(null);

  // Broken link checker state
  const [checkingHealth, setCheckingHealth] = React.useState(false);
  const [healthProgress, setHealthProgress] = React.useState({ completed: 0, total: 0 });
  const healthAbortRef = React.useRef<AbortController | null>(null);

  // Import/export state
  const [skipDupesOnImport, setSkipDupesOnImport] = React.useState(true);
  const [importingChromeBookmarks, setImportingChromeBookmarks] = React.useState(false);
  const [importStatus, setImportStatus] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Keyboard shortcut Ctrl/Cmd+K
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const collectionMap = React.useMemo(
    () => new Map(data.collections.map((c) => [c.id, c])),
    [data.collections]
  );

  const collectionCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    let unsorted = 0;
    for (const link of data.links) {
      if (link.collectionId && collectionMap.has(link.collectionId)) {
        counts.set(link.collectionId, (counts.get(link.collectionId) ?? 0) + 1);
      } else {
        unsorted += 1;
      }
    }
    return { counts, unsorted };
  }, [collectionMap, data.links]);

  const allTagStats = React.useMemo(() => collectAllTags(data.links), [data.links]);
  const allTags = React.useMemo(() => allTagStats.map((t) => t.tag), [allTagStats]);
  const duplicateGroups = React.useMemo(() => findDuplicateGroups(data.links), [data.links]);

  const healthCounts = React.useMemo(() => {
    const stats = { healthy: 0, broken: 0, restricted: 0, skipped: 0, unchecked: 0 };
    for (const link of data.links) {
      stats[link.health.status] += 1;
    }
    return stats;
  }, [data.links]);

  const recentThreshold = React.useMemo(() => Date.now() - 7 * 24 * 60 * 60 * 1000, []);

  const displayedLinks = React.useMemo(() => {
    const base = filterAndSortLinks(data.links, {
      query: searchQuery,
      favouritesOnly: section === 'favourites',
      collectionId:
        section === 'collection' && selectedCollectionId
          ? selectedCollectionId
          : section === 'unsorted'
            ? 'unsorted'
            : 'all',
      tag: activeTag,
      healthStatus: section === 'health' ? healthFilter : 'all',
      sortBy,
    });

    if (section === 'recent') {
      const recentOnes = base.filter((l) => l.createdAt >= recentThreshold);
      return recentOnes.length > 0 ? recentOnes : base.slice(0, 25);
    }

    return base;
  }, [
    activeTag,
    data.links,
    healthFilter,
    recentThreshold,
    searchQuery,
    section,
    selectedCollectionId,
    sortBy,
  ]);

  const handleDeleteLink = async (link: SavedLink) => {
    const deleted = await deleteLink(link.id);
    if (deleted) {
      setDeletedUndo(deleted);
      setTimeout(() => {
        setDeletedUndo((curr) => (curr?.id === deleted.id ? null : curr));
      }, 5500);
    }
  };

  const runHealthCheck = async (targetLinks: SavedLink[]) => {
    if (checkingHealth || targetLinks.length === 0) return;

    const controller = new AbortController();
    healthAbortRef.current = controller;
    setCheckingHealth(true);
    setHealthProgress({ completed: 0, total: targetLinks.length });

    const pendingBatch: Array<{ id: string; health: LinkHealth }> = [];
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const flushBatch = async () => {
      if (pendingBatch.length === 0) return;
      const toWrite = pendingBatch.splice(0, pendingBatch.length);
      await updateHealthBatch(toWrite);
    };

    try {
      await checkLinksBatch(
        targetLinks,
        (id, health, completed, total) => {
          setHealthProgress({ completed, total });
          pendingBatch.push({ id, health });
          if (pendingBatch.length >= 4) {
            void flushBatch();
          } else if (!flushTimer) {
            flushTimer = setTimeout(() => {
              flushTimer = null;
              void flushBatch();
            }, 350);
          }
        },
        { concurrency: 4, timeoutMs: 9000, signal: controller.signal }
      );
      if (flushTimer) clearTimeout(flushTimer);
      await flushBatch();
    } finally {
      setCheckingHealth(false);
      healthAbortRef.current = null;
    }
  };

  const recheckSingleLink = async (link: SavedLink) => {
    const health = await checkLinkHealth(link.url);
    await updateHealthBatch([{ id: link.id, health }]);
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus(null);

    try {
      const text = await file.text();
      const isHtml =
        file.name.toLowerCase().endsWith('.html') ||
        file.name.toLowerCase().endsWith('.htm') ||
        text.trimStart().startsWith('<!DOCTYPE') ||
        text.trimStart().startsWith('<');

      const parsed = isHtml
        ? parseBookmarksHtmlImport(text, data.settings)
        : parseJsonImport(text, data.settings);

      if (parsed.links.length === 0) {
        setImportStatus({
          type: 'error',
          message: 'No valid links were found in the selected file.',
        });
        return;
      }

      const summary = await importPayload(parsed, { skipDuplicates: skipDupesOnImport });
      setImportStatus({
        type: 'success',
        message: `Imported ${summary.addedLinks} link${summary.addedLinks === 1 ? '' : 's'} and ${summary.addedCollections} new collection${summary.addedCollections === 1 ? '' : 's'}${summary.skippedDuplicates > 0 ? ` (${summary.skippedDuplicates} duplicates skipped)` : ''}.`,
      });
    } catch (err) {
      setImportStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to parse import file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleImportChromeBookmarks = async () => {
    if (typeof chrome === 'undefined' || !chrome.bookmarks?.getTree) {
      setImportStatus({
        type: 'error',
        message: 'Chrome Bookmarks API is only available when running as a loaded extension.',
      });
      return;
    }

    setImportingChromeBookmarks(true);
    setImportStatus(null);
    try {
      const tree = await chrome.bookmarks.getTree();
      const parsed = parseChromeBookmarksTree(tree, data.settings);
      if (parsed.links.length === 0) {
        setImportStatus({
          type: 'error',
          message: 'No Chrome bookmarks were found to import.',
        });
        return;
      }

      const summary = await importPayload(parsed, { skipDuplicates: skipDupesOnImport });
      setImportStatus({
        type: 'success',
        message: `Imported ${summary.addedLinks} Chrome bookmark${summary.addedLinks === 1 ? '' : 's'} and ${summary.addedCollections} new collection${summary.addedCollections === 1 ? '' : 's'}${summary.skippedDuplicates > 0 ? ` (${summary.skippedDuplicates} duplicates skipped)` : ''}.`,
      });
    } catch (err) {
      setImportStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to read Chrome bookmarks.',
      });
    } finally {
      setImportingChromeBookmarks(false);
    }
  };

  const mergeDuplicateGroup = async (links: SavedLink[]) => {
    if (links.length < 2) return;
    // Keep the one with the longest note or newest update, merge unique tags & note snippets
    const sorted = [...links].sort(
      (a, b) => (b.note.length > 0 ? 1 : 0) - (a.note.length > 0 ? 1 : 0) || b.updatedAt - a.updatedAt
    );
    const primary = sorted[0];
    const others = sorted.slice(1);
    const mergedTags = Array.from(new Set(links.flatMap((l) => l.tags)));
    const extraNotes = others
      .map((l) => l.note.trim())
      .filter((n) => n && n !== primary.note.trim());
    const mergedNote = [primary.note.trim(), ...extraNotes].filter(Boolean).join('\n\n');
    const anyFav = links.some((l) => l.isFavourite);

    await updateLink(primary.id, {
      tags: mergedTags,
      note: mergedNote,
      isFavourite: anyFav,
    });
    await deleteLinksMany(others.map((l) => l.id));
  };

  const favouriteCount = React.useMemo(
    () => data.links.filter((l) => l.isFavourite).length,
    [data.links]
  );

  const activeSectionTitle = React.useMemo(() => {
    switch (section) {
      case 'all':
        return 'All Saved Links';
      case 'recent':
        return 'Recently Saved';
      case 'favourites':
        return 'Favourites';
      case 'unsorted':
        return 'Unsorted Links';
      case 'collection':
        return collectionMap.get(selectedCollectionId ?? '')?.name ?? 'Collection';
      case 'duplicates':
        return 'Duplicate URL Inspector';
      case 'health':
        return 'Link Health Checker';
      case 'backup':
        return 'Import & Export';
      case 'settings':
        return 'Preferences';
    }
  }, [collectionMap, section, selectedCollectionId]);

  const isLinkListingSection =
    section === 'all' ||
    section === 'recent' ||
    section === 'favourites' ||
    section === 'unsorted' ||
    section === 'collection';

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={250}>
        <div className="flex min-h-screen bg-paper text-ink">
          {/* Sidebar */}
          <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-border bg-paper px-3.5 py-4">
            {/* Brand */}
            <div className="mb-5 flex items-center justify-between px-1.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface p-1 shadow-2xs">
                  <img
                    src="./linkshelf-mark.png"
                    alt="LinkShelf"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <h1 className="font-serif text-2xl leading-none tracking-tight text-ink">
                    LinkShelf
                  </h1>
                  <p className="mt-0.5 text-[10.5px] font-medium text-ink-muted">
                    Personal Knowledge Shelf
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto pr-0.5">
              {/* Primary Views */}
              <nav className="space-y-0.5">
                <SidebarItem
                  icon={Archive}
                  label="All Links"
                  count={data.links.length}
                  active={section === 'all'}
                  onClick={() => {
                    setSection('all');
                    setSelectedCollectionId(null);
                  }}
                />
                <SidebarItem
                  icon={Clock}
                  label="Recently Saved"
                  active={section === 'recent'}
                  onClick={() => {
                    setSection('recent');
                    setSelectedCollectionId(null);
                  }}
                />
                <SidebarItem
                  icon={Star}
                  label="Favourites"
                  count={favouriteCount}
                  active={section === 'favourites'}
                  onClick={() => {
                    setSection('favourites');
                    setSelectedCollectionId(null);
                  }}
                />
                <SidebarItem
                  icon={Inbox}
                  label="Unsorted"
                  count={collectionCounts.unsorted}
                  active={section === 'unsorted'}
                  onClick={() => {
                    setSection('unsorted');
                    setSelectedCollectionId(null);
                  }}
                />
              </nav>

              {/* Collections */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Collections
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCollection(null);
                      setCollectionDialogOpen(true);
                    }}
                    className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-forest cursor-pointer"
                    title="New collection"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-0.5">
                  {data.collections.map((col) => {
                    const active = section === 'collection' && selectedCollectionId === col.id;
                    const count = collectionCounts.counts.get(col.id) ?? 0;
                    return (
                      <div
                        key={col.id}
                        className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-forest-soft text-forest'
                            : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSection('collection');
                            setSelectedCollectionId(col.id);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: col.color }}
                          />
                          <span className="truncate">{col.name}</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-ink-muted group-hover:hidden">
                            {count}
                          </span>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Manage ${col.name}`}
                                className="hidden rounded-xs p-0.5 text-ink-muted hover:bg-paper hover:text-ink group-hover:inline-flex cursor-pointer"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingCollection(col);
                                  setCollectionDialogOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Rename / Color
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setCollectionToDelete(col)}
                                className="text-danger focus:bg-danger-soft focus:text-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete collection
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tags */}
              {allTagStats.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Tags
                    </span>
                    {activeTag && (
                      <button
                        type="button"
                        onClick={() => setActiveTag(null)}
                        className="text-[10.5px] font-medium text-forest hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 px-1.5">
                    {allTagStats.slice(0, 18).map(({ tag, count }) => {
                      const active = activeTag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setActiveTag((curr) => (curr === tag ? null : tag));
                            if (!isLinkListingSection) setSection('all');
                          }}
                          className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-forest bg-forest text-paper'
                              : 'border-border bg-surface text-ink-secondary hover:border-forest-border hover:text-forest'
                          }`}
                        >
                          <Hash className="h-2.5 w-2.5 opacity-60" />
                          {tag}
                          <span className="ml-0.5 opacity-60">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Maintenance & Settings */}
              <div>
                <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Shelf Tools
                </div>
                <nav className="space-y-0.5">
                  <SidebarItem
                    icon={CopyCheck}
                    label="Duplicates"
                    count={duplicateGroups.length}
                    badgeVariant={duplicateGroups.length > 0 ? 'amber' : undefined}
                    active={section === 'duplicates'}
                    onClick={() => setSection('duplicates')}
                  />
                  <SidebarItem
                    icon={Activity}
                    label="Link Health"
                    count={healthCounts.broken}
                    badgeVariant={healthCounts.broken > 0 ? 'danger' : undefined}
                    active={section === 'health'}
                    onClick={() => setSection('health')}
                  />
                  <SidebarItem
                    icon={Download}
                    label="Import & Export"
                    active={section === 'backup'}
                    onClick={() => setSection('backup')}
                  />
                  <SidebarItem
                    icon={Settings2}
                    label="Preferences"
                    active={section === 'settings'}
                    onClick={() => setSection('settings')}
                  />
                </nav>
              </div>
            </div>

            <div className="mt-3 border-t border-border pt-3 text-[11px] text-ink-muted">
              100% local Chrome storage · Zero external accounts
            </div>
          </aside>

          {/* Main Area */}
          <main className="flex min-w-0 flex-1 flex-col">
            {/* Top Bar */}
            <header className="sticky top-0 z-20 border-b border-border bg-paper/95 px-8 py-4 backdrop-blur-xs">
              <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl leading-tight tracking-tight text-ink">
                    {activeSectionTitle}
                  </h2>
                  {section === 'collection' &&
                    selectedCollectionId &&
                    collectionMap.get(selectedCollectionId)?.description && (
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {collectionMap.get(selectedCollectionId)?.description}
                      </p>
                    )}
                </div>

                <div className="flex items-center gap-2">
                  {(isLinkListingSection || section === 'health') && (
                    <div className="relative w-64">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                      <Input
                        ref={searchInputRef}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search links, notes, #tags..."
                        className="h-9 pl-8 pr-7 text-xs"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {isLinkListingSection && (
                    <Select
                      value={sortBy}
                      onValueChange={(v) => setSortBy(v as SortOption)}
                    >
                      <SelectTrigger className="h-9 w-36 text-xs">
                        <SlidersHorizontal className="mr-1 h-3.5 w-3.5 text-ink-muted" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="newest">Newest first</SelectItem>
                        <SelectItem value="oldest">Oldest first</SelectItem>
                        <SelectItem value="updated">Recently edited</SelectItem>
                        <SelectItem value="title">Title A–Z</SelectItem>
                      </SelectContent>
                    </Select>
                  )}

                  <Button type="button" size="default" onClick={() => setAddLinkOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Add Link
                  </Button>
                </div>
              </div>
            </header>

            {/* Section Body */}
            <div className="mx-auto w-full max-w-4xl flex-1 px-8 py-6">
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-border bg-surface"
                    />
                  ))}
                </div>
              ) : isLinkListingSection ? (
                <div className="space-y-3">
                  {activeTag && (
                    <div className="flex items-center gap-2 text-xs text-ink-secondary">
                      <span>Filtered by tag:</span>
                      <Badge variant="default" className="gap-1">
                        #{activeTag}
                        <button
                          type="button"
                          onClick={() => setActiveTag(null)}
                          className="ml-0.5 hover:text-ink cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    </div>
                  )}

                  {displayedLinks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/70 px-6 py-14 text-center">
                      <BookmarkCheck className="mb-3 h-8 w-8 text-forest/55" />
                      <h3 className="text-sm font-semibold text-ink">No links in this view</h3>
                      <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
                        Save webpages from the LinkShelf popup, right-click any page in Chrome, or add a link manually.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => setAddLinkOpen(true)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add your first link
                      </Button>
                    </div>
                  ) : (
                    <AnimatePresence initial={false}>
                      {displayedLinks.map((link) => (
                        <LinkRow
                          key={link.id}
                          link={link}
                          collection={
                            link.collectionId ? collectionMap.get(link.collectionId) : undefined
                          }
                          onToggleFavourite={(item) =>
                            void updateLink(item.id, { isFavourite: !item.isFavourite })
                          }
                          onEdit={(item) => setEditingLink(item)}
                          onDelete={(item) => void handleDeleteLink(item)}
                          onTagClick={(tag) =>
                            setActiveTag((curr) => (curr === tag ? null : tag))
                          }
                        />
                      ))}
                    </AnimatePresence>
                  )}
                </div>
              ) : section === 'duplicates' ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-surface p-4">
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      LinkShelf normalizes URLs using your preferences (such as stripping{' '}
                      <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[11px]">
                        utm_*
                      </code>{' '}
                      tracking parameters and trailing slashes). Any duplicate groups appear below so you can merge their notes and tags.
                    </p>
                  </div>

                  {duplicateGroups.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/70 px-6 py-12 text-center">
                      <CheckCircle2 className="mb-2.5 h-7 w-7 text-forest" />
                      <h3 className="text-sm font-semibold text-ink">No duplicate URLs found</h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        Every link on your shelf points to a unique normalized URL.
                      </p>
                    </div>
                  ) : (
                    duplicateGroups.map((group) => (
                      <div
                        key={group.normalizedUrl}
                        className="rounded-xl border border-border bg-surface p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                          <div className="min-w-0">
                            <span className="font-mono text-xs font-medium text-ink">
                              {group.normalizedUrl}
                            </span>
                            <p className="text-[11px] text-amber">
                              {group.links.length} matching entries
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="soft"
                            onClick={() => void mergeDuplicateGroup(group.links)}
                          >
                            Merge notes & keep newest
                          </Button>
                        </div>

                        <div className="space-y-2">
                          {group.links.map((link) => (
                            <LinkRow
                              key={link.id}
                              link={link}
                              collection={
                                link.collectionId ? collectionMap.get(link.collectionId) : undefined
                              }
                              compact
                              onToggleFavourite={(item) =>
                                void updateLink(item.id, { isFavourite: !item.isFavourite })
                              }
                              onEdit={(item) => setEditingLink(item)}
                              onDelete={(item) => void handleDeleteLink(item)}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : section === 'health' ? (
                <div className="space-y-4">
                  {/* Health summary & controls */}
                  <div className="rounded-xl border border-border bg-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-ink">
                          Check saved URLs for broken or unreachable pages
                        </h3>
                        <p className="text-xs text-ink-muted">
                          Runs locally from your browser using HEAD/GET requests. Sites returning 401/403/429 are labeled Restricted rather than Broken.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {checkingHealth ? (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => healthAbortRef.current?.abort()}
                          >
                            <Square className="h-3.5 w-3.5" />
                            Stop ({healthProgress.completed}/{healthProgress.total})
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={data.links.length === 0}
                              onClick={() => {
                                const toCheck = data.links.filter(
                                  (l) =>
                                    l.health.status === 'unchecked' ||
                                    l.health.status === 'broken'
                                );
                                void runHealthCheck(toCheck.length > 0 ? toCheck : data.links);
                              }}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Check Unchecked & Broken
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={data.links.length === 0}
                              onClick={() => void runHealthCheck(data.links)}
                            >
                              <Activity className="h-3.5 w-3.5" />
                              Scan All ({data.links.length})
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {checkingHealth && (
                      <div className="mt-3">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-forest transition-all duration-200"
                            style={{
                              width: `${
                                healthProgress.total > 0
                                  ? Math.round(
                                      (healthProgress.completed / healthProgress.total) * 100
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Filter pills */}
                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border pt-3">
                      {(
                        [
                          { id: 'all', label: `All (${data.links.length})` },
                          { id: 'broken', label: `Broken (${healthCounts.broken})` },
                          { id: 'restricted', label: `Restricted (${healthCounts.restricted})` },
                          { id: 'healthy', label: `Live (${healthCounts.healthy})` },
                          { id: 'unchecked', label: `Unchecked (${healthCounts.unchecked})` },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setHealthFilter(pill.id)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            healthFilter === pill.id
                              ? 'border-forest bg-forest text-paper'
                              : 'border-border bg-paper text-ink-secondary hover:border-border-strong'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Health results */}
                  <div className="space-y-2.5">
                    {filterAndSortLinks(data.links, {
                      query: searchQuery,
                      healthStatus: healthFilter,
                      sortBy: 'newest',
                    }).map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noreferrer"
                              className="truncate text-sm font-semibold text-ink hover:text-forest"
                            >
                              {link.title}
                            </a>
                            {link.health.status === 'healthy' && (
                              <Badge variant="default">
                                <CheckCircle2 className="h-3 w-3" />
                                Live {link.health.statusCode ?? ''}
                              </Badge>
                            )}
                            {link.health.status === 'broken' && (
                              <Badge variant="danger">
                                <XCircle className="h-3 w-3" />
                                {link.health.statusCode
                                  ? `Broken (${link.health.statusCode})`
                                  : 'Broken'}
                              </Badge>
                            )}
                            {link.health.status === 'restricted' && (
                              <Badge variant="amber">
                                <ShieldAlert className="h-3 w-3" />
                                Restricted ({link.health.statusCode})
                              </Badge>
                            )}
                            {link.health.status === 'skipped' && (
                              <Badge variant="neutral">Skipped</Badge>
                            )}
                            {link.health.status === 'unchecked' && (
                              <Badge variant="outline">Unchecked</Badge>
                            )}
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
                            {link.url}
                          </p>
                          {(link.health.error || link.health.checkedAt) && (
                            <p className="mt-1 text-[11px] text-ink-secondary">
                              {link.health.error ? `${link.health.error} · ` : ''}
                              {link.health.checkedAt
                                ? `Checked ${formatFullDate(link.health.checkedAt)}`
                                : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => void recheckSingleLink(link)}
                          >
                            <RefreshCw className="h-3 w-3" />
                            Recheck
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => setEditingLink(link)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="destructive-ghost"
                            size="xs"
                            onClick={() => void handleDeleteLink(link)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : section === 'backup' ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {/* Export */}
                  <div className="rounded-xl border border-border bg-surface p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <Download className="h-4 w-4 text-forest" />
                      <h3 className="text-sm font-semibold text-ink">Export your shelf</h3>
                    </div>
                    <p className="mb-4 text-xs leading-relaxed text-ink-secondary">
                      Back up your entire LinkShelf library, personal notes, tags, and collections locally.
                    </p>

                    <div className="space-y-2.5">
                      <Button
                        type="button"
                        variant="default"
                        className="w-full justify-start"
                        onClick={() =>
                          downloadFile(
                            exportAsJson(data),
                            `linkshelf-backup-${new Date().toISOString().slice(0, 10)}.json`,
                            'application/json'
                          )
                        }
                      >
                        <FileJson className="h-4 w-4" />
                        Export full backup (.json)
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-start"
                        onClick={() =>
                          downloadFile(
                            exportAsBookmarksHtml(data),
                            `linkshelf-bookmarks-${new Date().toISOString().slice(0, 10)}.html`,
                            'text/html'
                          )
                        }
                      >
                        <FileCode2 className="h-4 w-4 text-forest" />
                        Export Netscape Bookmarks (.html)
                      </Button>
                    </div>
                  </div>

                  {/* Import */}
                  <div className="rounded-xl border border-border bg-surface p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <Upload className="h-4 w-4 text-forest" />
                      <h3 className="text-sm font-semibold text-ink">Import links</h3>
                    </div>
                    <p className="mb-4 text-xs leading-relaxed text-ink-secondary">
                      Import a LinkShelf JSON backup or standard Chrome/Firefox Bookmarks HTML file.
                    </p>

                    <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-paper px-3 py-2.5">
                      <div>
                        <p className="text-xs font-medium text-ink">Skip duplicate URLs</p>
                        <p className="text-[11px] text-ink-muted">
                          Prevents adding URLs already on your shelf
                        </p>
                      </div>
                      <Switch
                        checked={skipDupesOnImport}
                        onCheckedChange={setSkipDupesOnImport}
                      />
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.html,.htm,application/json,text/html"
                      className="hidden"
                      onChange={(e) => void handleImportFile(e)}
                    />

                    <div className="space-y-2.5">
                      <Button
                        type="button"
                        variant="default"
                        className="w-full justify-center"
                        disabled={importingChromeBookmarks}
                        onClick={() => void handleImportChromeBookmarks()}
                      >
                        <Bookmark className="h-4 w-4" />
                        {importingChromeBookmarks
                          ? 'Importing Chrome bookmarks...'
                          : 'Import from Chrome Bookmarks'}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-center"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="h-4 w-4" />
                        Choose .json or .html file
                      </Button>
                    </div>

                    {importStatus && (
                      <div
                        className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                          importStatus.type === 'success'
                            ? 'border-forest-border bg-forest-soft text-forest'
                            : 'border-danger/25 bg-danger-soft text-danger'
                        }`}
                      >
                        {importStatus.message}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Preferences */
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-surface p-5">
                    <h3 className="mb-3 text-sm font-semibold text-ink">
                      URL Normalization & Duplicate Detection
                    </h3>
                    <div className="divide-y divide-border">
                      <SettingRow
                        title="Strip tracking query parameters"
                        description="Ignore utm_*, fbclid, gclid, and similar referral parameters when detecting duplicate URLs."
                        checked={data.settings.stripTrackingParams}
                        onCheckedChange={(v) => void updateSettings({ stripTrackingParams: v })}
                      />
                      <SettingRow
                        title="Ignore trailing slashes"
                        description="Treat https://site.com/guide/ and https://site.com/guide as the same URL."
                        checked={data.settings.ignoreTrailingSlash}
                        onCheckedChange={(v) => void updateSettings({ ignoreTrailingSlash: v })}
                      />
                      <SettingRow
                        title="Ignore #hash fragments"
                        description="Treat URLs that differ only by #section anchor as duplicates."
                        checked={data.settings.ignoreUrlHash}
                        onCheckedChange={(v) => void updateSettings({ ignoreUrlHash: v })}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-surface p-5">
                    <h3 className="mb-3 text-sm font-semibold text-ink">
                      Extension Behaviour
                    </h3>
                    <div className="divide-y divide-border">
                      <SettingRow
                        title="Show saved badge on toolbar icon"
                        description="Display a forest-green ✓ badge when the active tab is already saved on your shelf."
                        checked={data.settings.showBadgeOnSavedTab}
                        onCheckedChange={(v) => void updateSettings({ showBadgeOnSavedTab: v })}
                      />

                      <div className="flex items-center justify-between gap-4 py-3">
                        <div>
                          <p className="text-xs font-medium text-ink">
                            Default collection for quick-save
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            Used by right-click context menu and new popup saves.
                          </p>
                        </div>
                        <div className="w-48">
                          <Select
                            value={data.settings.defaultCollectionId ?? '__unsorted__'}
                            onValueChange={(val) =>
                              void updateSettings({
                                defaultCollectionId: val === '__unsorted__' ? null : val,
                              })
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder="Unsorted" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__unsorted__">Unsorted</SelectItem>
                              {data.collections.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-surface p-5">
                    <h3 className="mb-3 text-sm font-semibold text-ink">
                      Address Bar Search &amp; Shortcuts
                    </h3>
                    <div className="divide-y divide-border text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                        <div>
                          <p className="font-medium text-ink">
                            Search saved links from Chrome’s top address bar
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            Click Chrome’s top URL bar, type{' '}
                            <kbd className="rounded border border-border bg-paper px-1.5 py-0.5 font-mono text-[10.5px] text-ink">
                              shelf
                            </kbd>{' '}
                            and press{' '}
                            <kbd className="rounded border border-border bg-paper px-1.5 py-0.5 font-mono text-[10.5px] text-ink">
                              Tab
                            </kbd>{' '}
                            until the bar says <span className="font-medium text-forest">Search LinkShelf</span>, then type any title, note, or #tag.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3">
                        <span className="font-medium text-ink">Open LinkShelf popup</span>
                        <kbd className="rounded border border-border bg-paper px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                          Ctrl+Shift+L
                        </kbd>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                        <span className="font-medium text-ink">Quick-save active tab</span>
                        <kbd className="rounded border border-border bg-paper px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                          Alt+Shift+S
                        </kbd>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-danger/25 bg-surface p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-danger">Reset local shelf</h3>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Permanently delete all saved links and restore default starter collections.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setConfirmClearOpen(true)}
                      >
                        Clear all data
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <footer className="mt-auto border-t border-border px-8 py-3.5">
              <div className="mx-auto flex max-w-4xl items-center justify-between text-xs text-ink-muted">
                <span>LinkShelf · Local-first personal link organizer</span>
                <p>
                  Built with <span className="text-forest">♥</span> &amp; lots of coffee by{' '}
                  <a
                    href="#"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (e.currentTarget.getAttribute('href') === '#') {
                        e.preventDefault();
                      }
                    }}
                    className="font-medium text-ink-secondary underline decoration-border-strong underline-offset-2 transition-colors hover:text-forest hover:decoration-forest"
                  >
                    Kunj Sampat
                  </a>
                </p>
              </div>
            </footer>
          </main>
        </div>

        {/* Undo Toast */}
        <AnimatePresence>
          {deletedUndo && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              className="fixed bottom-5 right-6 z-40 flex items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-xs text-paper shadow-xl"
            >
              <span>Removed “{deletedUndo.title}”</span>
              <button
                type="button"
                onClick={() => {
                  const item = deletedUndo;
                  setDeletedUndo(null);
                  void restoreLink(item);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-forest px-2.5 py-1 text-[11px] font-medium text-paper hover:bg-forest-hover cursor-pointer"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dialogs */}
        <AddLinkDialog
          open={addLinkOpen}
          onOpenChange={setAddLinkOpen}
          collections={data.collections}
          allTags={allTags}
          existingLinks={data.links}
          settings={data.settings}
          defaultCollectionId={
            section === 'collection' ? selectedCollectionId : data.settings.defaultCollectionId
          }
          onSave={saveLink}
        />

        <EditLinkDialog
          open={Boolean(editingLink)}
          onOpenChange={(open) => {
            if (!open) setEditingLink(null);
          }}
          link={editingLink}
          collections={data.collections}
          allTags={allTags}
          existingLinks={data.links}
          settings={data.settings}
          onSave={updateLink}
        />

        <CollectionDialog
          open={collectionDialogOpen}
          onOpenChange={setCollectionDialogOpen}
          collection={editingCollection}
          onSubmit={async (payload) => {
            if (editingCollection) {
              await updateCollection(editingCollection.id, payload);
            } else {
              const created = await createCollection(payload);
              setSection('collection');
              setSelectedCollectionId(created.id);
            }
          }}
        />

        {/* Delete Collection Confirmation */}
        <Dialog
          open={Boolean(collectionToDelete)}
          onOpenChange={(open) => {
            if (!open) setCollectionToDelete(null);
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Delete “{collectionToDelete?.name}”?</DialogTitle>
              <DialogDescription>
                Choose what happens to links inside this collection.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col sm:flex-row">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!collectionToDelete) return;
                  void deleteCollection(collectionToDelete.id, 'move_to_unsorted').then(() => {
                    if (selectedCollectionId === collectionToDelete.id) {
                      setSection('all');
                      setSelectedCollectionId(null);
                    }
                    setCollectionToDelete(null);
                  });
                }}
              >
                Move links to Unsorted
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (!collectionToDelete) return;
                  void deleteCollection(collectionToDelete.id, 'delete_links').then(() => {
                    if (selectedCollectionId === collectionToDelete.id) {
                      setSection('all');
                      setSelectedCollectionId(null);
                    }
                    setCollectionToDelete(null);
                  });
                }}
              >
                Delete collection & links
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Confirm Clear All */}
        <Dialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-danger">
                <AlertTriangle className="h-4 w-4" />
                Reset LinkShelf data?
              </DialogTitle>
              <DialogDescription>
                This permanently removes all {data.links.length} saved links and custom collections from Chrome local storage.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setConfirmClearOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  void clearAll().then(() => setConfirmClearOpen(false));
                }}
              >
                Yes, reset everything
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </TooltipProvider>
    </MotionConfig>
  );
}

function SidebarItem({
  icon: Icon,
  label,
  count,
  active,
  badgeVariant,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  count?: number;
  active: boolean;
  badgeVariant?: 'amber' | 'danger';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
        active
          ? 'bg-forest-soft text-forest'
          : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
      }`}
    >
      <span className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
      {count !== undefined && (
        <span
          className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${
            badgeVariant === 'danger' && count > 0
              ? 'bg-danger-soft text-danger'
              : badgeVariant === 'amber' && count > 0
                ? 'bg-amber-soft text-amber'
                : active
                  ? 'text-forest'
                  : 'text-ink-muted'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function SettingRow({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="text-xs font-medium text-ink">{title}</p>
        <p className="text-[11px] text-ink-muted">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
