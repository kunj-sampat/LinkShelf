import * as React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Library,
  Plus,
  Search,
  Sparkles,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import { useLinkShelf } from '@/hooks/useLinkShelf';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TooltipProvider } from '@/components/ui/tooltip';
import { TagInput } from '@/components/TagInput';
import { LinkRow } from '@/components/LinkRow';
import { EditLinkDialog } from '@/components/EditLinkDialog';
import { CollectionDialog } from '@/components/CollectionDialog';
import { collectAllTags, filterAndSortLinks } from '@/lib/search';
import { ensureHttpProtocol, extractDomain, isValidUserUrl, normalizeUrl } from '@/lib/url';
import type { SavedLink } from '@/types/linkshelf';

type PopupTab = 'recent' | 'favourites' | 'collections';

interface ActiveTabInfo {
  url: string;
  title: string;
  faviconUrl?: string;
  isWebPage: boolean;
}

export function PopupApp() {
  const {
    data,
    loading,
    saveLink,
    updateLink,
    deleteLink,
    restoreLink,
    createCollection,
  } = useLinkShelf();

  const [activeTabInfo, setActiveTabInfo] = React.useState<ActiveTabInfo>({
    url: '',
    title: '',
    isWebPage: false,
  });

  // Composer form state
  const [composerOpen, setComposerOpen] = React.useState(true);
  const [manualMode, setManualMode] = React.useState(false);
  const [draftUrl, setDraftUrl] = React.useState('');
  const [draftTitle, setDraftTitle] = React.useState('');
  const [draftNote, setDraftNote] = React.useState('');
  const [draftCollectionId, setDraftCollectionId] = React.useState<string>('__unsorted__');
  const [draftTags, setDraftTags] = React.useState<string[]>([]);
  const [draftFavourite, setDraftFavourite] = React.useState(false);
  const [saveFeedback, setSaveFeedback] = React.useState<string | null>(null);
  const [urlError, setUrlError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Browse / search state
  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeView, setActiveView] = React.useState<PopupTab>('recent');
  const [selectedCollectionFilter, setSelectedCollectionFilter] = React.useState<string>('all');
  const [activeTagFilter, setActiveTagFilter] = React.useState<string | null>(null);

  // Dialogs & undo toast
  const [editingLink, setEditingLink] = React.useState<SavedLink | null>(null);
  const [collectionDialogOpen, setCollectionDialogOpen] = React.useState(false);
  const [deletedUndo, setDeletedUndo] = React.useState<SavedLink | null>(null);

  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Query active browser tab on popup open
  React.useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        if (tab?.url) {
          const isWeb = tab.url.startsWith('http://') || tab.url.startsWith('https://');
          setActiveTabInfo({
            url: tab.url,
            title: tab.title || tab.url,
            faviconUrl: tab.favIconUrl,
            isWebPage: isWeb,
          });
          if (isWeb) {
            setDraftUrl(tab.url);
            setDraftTitle(tab.title || tab.url);
          } else {
            setComposerOpen(false);
          }
        }
      });
    }
  }, []);

  // Keyboard shortcut: Ctrl/Cmd+K focuses search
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

  const allTagStats = React.useMemo(() => collectAllTags(data.links), [data.links]);
  const allTags = React.useMemo(() => allTagStats.map((t) => t.tag), [allTagStats]);
  const collectionMap = React.useMemo(
    () => new Map(data.collections.map((c) => [c.id, c])),
    [data.collections]
  );

  // Detect duplicate against draftUrl (or active tab)
  const existingDuplicate = React.useMemo(() => {
    const candidateRaw = draftUrl.trim();
    if (!candidateRaw) return undefined;
    const norm = normalizeUrl(ensureHttpProtocol(candidateRaw), data.settings);
    return data.links.find((l) => l.normalizedUrl === norm);
  }, [data.links, data.settings, draftUrl]);

  // Populate composer when an existing duplicate is first detected for active tab
  const hydratedIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (loading) return;
    if (existingDuplicate && hydratedIdRef.current !== existingDuplicate.id && !manualMode) {
      hydratedIdRef.current = existingDuplicate.id;
      setDraftTitle(existingDuplicate.title);
      setDraftNote(existingDuplicate.note);
      setDraftCollectionId(existingDuplicate.collectionId ?? '__unsorted__');
      setDraftTags(existingDuplicate.tags);
      setDraftFavourite(existingDuplicate.isFavourite);
      // Keep popup roomy if already saved unless user expands to edit
      setComposerOpen(false);
    } else if (!existingDuplicate && !manualMode && data.settings.defaultCollectionId) {
      setDraftCollectionId(data.settings.defaultCollectionId);
    }
  }, [data.settings.defaultCollectionId, existingDuplicate, loading, manualMode]);

  const handleSaveSubmit = async (e?: React.FormEvent, allowDuplicate = false) => {
    e?.preventDefault();
    const preparedUrl = ensureHttpProtocol(draftUrl);
    if (!isValidUserUrl(preparedUrl)) {
      setUrlError('Enter a valid URL (https://...)');
      return;
    }

    setSaving(true);
    setUrlError(null);
    try {
      const res = await saveLink(
        {
          url: preparedUrl,
          title: draftTitle.trim() || preparedUrl,
          note: draftNote.trim(),
          collectionId: draftCollectionId === '__unsorted__' ? null : draftCollectionId,
          tags: draftTags,
          isFavourite: draftFavourite,
          faviconUrl:
            preparedUrl === activeTabInfo.url ? activeTabInfo.faviconUrl : undefined,
        },
        {
          updateIfDuplicate: !allowDuplicate,
          allowDuplicate,
        }
      );

      if (res.updatedExisting) {
        setSaveFeedback('Updated existing shelf entry');
      } else if (res.wasDuplicate && allowDuplicate) {
        setSaveFeedback('Saved as separate copy');
      } else {
        setSaveFeedback('Saved to LinkShelf');
      }

      if (manualMode) {
        setManualMode(false);
        setDraftUrl('');
        setDraftTitle('');
        setDraftNote('');
        setDraftTags([]);
        setDraftFavourite(false);
      }

      setTimeout(() => setSaveFeedback(null), 2400);
    } finally {
      setSaving(false);
    }
  };

  const startManualAdd = () => {
    setManualMode(true);
    setComposerOpen(true);
    setDraftUrl('');
    setDraftTitle('');
    setDraftNote('');
    setDraftTags([]);
    setDraftFavourite(false);
    setDraftCollectionId(data.settings.defaultCollectionId ?? '__unsorted__');
    setUrlError(null);
  };

  const restoreActiveTabMode = () => {
    setManualMode(false);
    hydratedIdRef.current = null;
    if (activeTabInfo.isWebPage) {
      setDraftUrl(activeTabInfo.url);
      setDraftTitle(activeTabInfo.title);
      setDraftNote('');
      setDraftTags([]);
      setDraftFavourite(false);
    } else {
      setComposerOpen(false);
    }
  };

  const openLibraryPage = (hash = '') => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getURL && chrome.tabs?.create) {
      const url = chrome.runtime.getURL(`options.html${hash}`);
      void chrome.tabs.create({ url });
    } else if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
      void chrome.runtime.openOptionsPage();
    } else {
      window.open(`options.html${hash}`, '_blank');
    }
  };

  const handleDelete = async (link: SavedLink) => {
    const deleted = await deleteLink(link.id);
    if (deleted) {
      setDeletedUndo(deleted);
      setTimeout(() => {
        setDeletedUndo((curr) => (curr?.id === deleted.id ? null : curr));
      }, 5000);
    }
  };

  const filteredLinks = React.useMemo(() => {
    return filterAndSortLinks(data.links, {
      query: searchQuery,
      favouritesOnly: activeView === 'favourites',
      collectionId:
        activeView === 'collections' ? selectedCollectionFilter : 'all',
      tag: activeTagFilter,
      sortBy: 'newest',
    });
  }, [activeTagFilter, activeView, data.links, searchQuery, selectedCollectionFilter]);

  const favouriteCount = React.useMemo(
    () => data.links.filter((l) => l.isFavourite).length,
    [data.links]
  );

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={250}>
        <div className="flex h-[585px] w-[420px] flex-col overflow-hidden bg-paper text-ink">
          {/* Header */}
          <header className="flex shrink-0 items-center justify-between border-b border-border bg-paper px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface p-1 shadow-2xs">
                <img
                  src="./linkshelf-mark.png"
                  alt="LinkShelf"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="flex items-baseline gap-2">
                <h1 className="font-serif text-xl leading-none tracking-tight text-ink">
                  LinkShelf
                </h1>
                <span className="text-[11px] font-medium text-ink-muted">
                  {data.links.length} {data.links.length === 1 ? 'link' : 'links'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => (manualMode ? restoreActiveTabMode() : startManualAdd())}
                title="Add a custom URL"
              >
                <Plus className="h-3.5 w-3.5" />
                {manualMode ? 'Current Tab' : 'Add URL'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => openLibraryPage()}
                title="Open full Library, Collections & Settings"
              >
                <Library className="h-3.5 w-3.5 text-forest" />
                Library
              </Button>
            </div>
          </header>

          {/* Main scrollable body */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-3">
            {/* Save / Duplicate Status Card */}
            {(activeTabInfo.isWebPage || manualMode) && (
              <section className="mb-3 rounded-xl border border-border bg-surface shadow-2xs">
                {/* Card Header Bar */}
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {existingDuplicate ? (
                      <>
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-forest-soft text-forest">
                          <Check className="h-3 w-3" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-forest">
                            Already on your shelf
                          </p>
                          <p className="truncate text-[11px] text-ink-muted">
                            {existingDuplicate.collectionId
                              ? `In ${collectionMap.get(existingDuplicate.collectionId)?.name ?? 'Collection'}`
                              : 'In Unsorted'}{' '}
                            · {extractDomain(existingDuplicate.url)}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-surface-muted text-ink-secondary">
                          <Sparkles className="h-3 w-3" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">
                            {manualMode ? 'Save a custom URL' : 'Save current page'}
                          </p>
                          {!manualMode && (
                            <p className="truncate font-mono text-[10.5px] text-ink-muted">
                              {extractDomain(activeTabInfo.url)}
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {saveFeedback && (
                      <Badge variant="default" className="text-[10px]">
                        {saveFeedback}
                      </Badge>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setComposerOpen((o) => !o)}
                      aria-expanded={composerOpen}
                    >
                      {existingDuplicate && !composerOpen ? 'Edit note' : composerOpen ? 'Hide' : 'Save'}
                      {composerOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>

                {/* Collapsible Form */}
                <AnimatePresence initial={false}>
                  {composerOpen && (
                    <motion.form
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      onSubmit={(e) => handleSaveSubmit(e, false)}
                      className="overflow-hidden border-t border-border"
                    >
                      <div className="space-y-2 p-3">
                        {manualMode && (
                          <div>
                            <Input
                              value={draftUrl}
                              onChange={(e) => {
                                setDraftUrl(e.target.value);
                                setUrlError(null);
                              }}
                              placeholder="https://..."
                              className="h-8 font-mono text-xs"
                              autoFocus
                              required
                            />
                            {urlError && (
                              <p className="mt-1 text-[11px] text-danger">{urlError}</p>
                            )}
                          </div>
                        )}

                        {existingDuplicate && manualMode && (
                          <div className="flex items-center gap-1.5 rounded-lg border border-amber/25 bg-amber-soft/70 px-2.5 py-1.5 text-[11px] text-amber">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Duplicate URL detected — saving updates “{existingDuplicate.title}”.
                            </span>
                          </div>
                        )}

                        <Input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder="Page title"
                          className="h-8 text-xs font-medium"
                        />

                        <Textarea
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          onKeyDown={(e) => {
                            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveSubmit();
                            }
                          }}
                          placeholder="Why are you saving this? Add a personal note..."
                          rows={2}
                          className="min-h-[54px] text-xs"
                        />

                        <div className="flex items-center gap-1.5">
                          <div className="flex-1">
                            <Select
                              value={draftCollectionId}
                              onValueChange={setDraftCollectionId}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Unsorted" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__unsorted__">Unsorted</SelectItem>
                                {data.collections.map((col) => (
                                  <SelectItem key={col.id} value={col.id}>
                                    <span className="inline-flex items-center gap-2">
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: col.color }}
                                      />
                                      {col.name}
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            title="New collection"
                            onClick={() => setCollectionDialogOpen(true)}
                          >
                            <FolderPlus className="h-3.5 w-3.5 text-ink-secondary" />
                          </Button>

                          <Button
                            type="button"
                            variant={draftFavourite ? 'soft' : 'outline'}
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            title={draftFavourite ? 'Favourited' : 'Mark favourite'}
                            onClick={() => setDraftFavourite((v) => !v)}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                draftFavourite ? 'fill-forest text-forest' : 'text-ink-muted'
                              }`}
                            />
                          </Button>
                        </div>

                        <TagInput
                          tags={draftTags}
                          onChange={setDraftTags}
                          suggestions={allTags}
                          compact
                          placeholder="Tags (Enter or comma)..."
                        />

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          {existingDuplicate ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={saving}
                              onClick={() => void handleSaveSubmit(undefined, true)}
                              className="text-ink-muted"
                            >
                              Save separate copy
                            </Button>
                          ) : (
                            <span className="text-[10.5px] text-ink-muted">
                              ⌘/Ctrl + Enter to save
                            </span>
                          )}

                          <Button type="submit" size="sm" disabled={saving}>
                            {saving
                              ? 'Saving...'
                              : existingDuplicate
                                ? 'Update Link'
                                : 'Save to Shelf'}
                          </Button>
                        </div>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </section>
            )}

            {/* Search + View Filters */}
            <div className="mb-2.5 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <Input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search titles, URLs, notes, tags..."
                  className="h-8 pl-8 pr-8 text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
                  {(
                    [
                      { id: 'recent', label: 'Recent' },
                      { id: 'favourites', label: `Favourites (${favouriteCount})` },
                      { id: 'collections', label: 'Collections' },
                    ] as const
                  ).map((tab) => {
                    const active = activeView === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveView(tab.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                          active
                            ? 'bg-surface text-forest shadow-2xs'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {activeTagFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveTagFilter(null)}
                    className="inline-flex items-center gap-1 rounded-md border border-forest-border bg-forest-soft px-2 py-0.5 text-[11px] font-medium text-forest cursor-pointer"
                  >
                    #{activeTagFilter}
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {activeView === 'collections' && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCollectionFilter('all')}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      selectedCollectionFilter === 'all'
                        ? 'border-forest bg-forest text-paper'
                        : 'border-border bg-surface text-ink-secondary hover:border-border-strong'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCollectionFilter('unsorted')}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      selectedCollectionFilter === 'unsorted'
                        ? 'border-forest bg-forest text-paper'
                        : 'border-border bg-surface text-ink-secondary hover:border-border-strong'
                    }`}
                  >
                    Unsorted
                  </button>
                  {data.collections.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setSelectedCollectionFilter(col.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedCollectionFilter === col.id
                          ? 'border-forest bg-forest text-paper'
                          : 'border-border bg-surface text-ink-secondary hover:border-border-strong'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor:
                            selectedCollectionFilter === col.id ? '#F7F6F2' : col.color,
                        }}
                      />
                      {col.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Links Feed */}
            <div className="flex-1 space-y-2 pb-2">
              {loading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-16 animate-pulse rounded-xl border border-border bg-surface"
                    />
                  ))}
                </div>
              ) : filteredLinks.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/60 px-4 py-8 text-center">
                  <BookmarkCheck className="mb-2 h-6 w-6 text-forest/60" />
                  <p className="text-xs font-semibold text-ink">
                    {data.links.length === 0
                      ? 'Your shelf is ready'
                      : 'No matching links found'}
                  </p>
                  <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-ink-muted">
                    {data.links.length === 0
                      ? 'Save the current tab above or right-click any webpage to save it with a personal note.'
                      : 'Try clearing your search query, switching collections, or removing active filters.'}
                  </p>
                  {(searchQuery || activeTagFilter || activeView !== 'recent') && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="mt-3"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveTagFilter(null);
                        setActiveView('recent');
                        setSelectedCollectionFilter('all');
                      }}
                    >
                      Reset filters
                    </Button>
                  )}
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {filteredLinks.slice(0, 40).map((link) => (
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
                      onDelete={(item) => void handleDelete(item)}
                      onTagClick={(tag) =>
                        setActiveTagFilter((curr) => (curr === tag ? null : tag))
                      }
                    />
                  ))}
                </AnimatePresence>
              )}

              {filteredLinks.length > 40 && (
                <div className="pt-1 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => openLibraryPage()}
                  >
                    View all {filteredLinks.length} links in Library
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Undo Toast */}
          <AnimatePresence>
            {deletedUndo && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                className="mx-3.5 mb-2.5 flex items-center justify-between gap-2 rounded-lg bg-ink px-3 py-2 text-xs text-paper shadow-lg"
              >
                <span className="truncate">Removed “{deletedUndo.title}”</span>
                <button
                  type="button"
                  onClick={() => {
                    const toRestore = deletedUndo;
                    setDeletedUndo(null);
                    void restoreLink(toRestore);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-forest px-2 py-0.5 text-[11px] font-medium text-paper hover:bg-forest-hover cursor-pointer"
                >
                  <Undo2 className="h-3 w-3" />
                  Undo
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer */}
          <footer className="shrink-0 space-y-1 border-t border-border bg-paper px-3.5 py-2 text-[10.5px] text-ink-muted">
            <div className="flex items-center justify-between">
              <span>Local-first · Private</span>
              <button
                type="button"
                onClick={() => openLibraryPage('#health')}
                className="font-medium text-forest hover:underline cursor-pointer"
              >
                Link Health & Import/Export →
              </button>
            </div>
            <p className="text-center text-[10.5px] text-ink-muted">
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
          </footer>
        </div>

        {/* Modals */}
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
          onSubmit={async (payload) => {
            const created = await createCollection(payload);
            setDraftCollectionId(created.id);
          }}
        />
      </TooltipProvider>
    </MotionConfig>
  );
}
