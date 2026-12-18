import * as React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpRight,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Globe,
  Hash,
  Link2,
  Plus,
  Search,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import { useLinkShelf } from '@/hooks/useLinkShelf';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  const [faviconErr, setFaviconErr] = React.useState(false);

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
          setFaviconErr(false);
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
        setSaveFeedback('Updated');
      } else if (res.wasDuplicate && allowDuplicate) {
        setSaveFeedback('Copy saved');
      } else {
        setSaveFeedback('Saved');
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

  const selectedCollectionObj =
    draftCollectionId !== '__unsorted__' ? collectionMap.get(draftCollectionId) : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={250}>
        <div className="flex h-[585px] w-[420px] flex-col overflow-hidden bg-paper text-ink">
          {/* Header */}
          <header className="flex shrink-0 items-center justify-between border-b border-border bg-surface/90 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-paper p-1">
                <img
                  src="./linkshelf-mark.png"
                  alt="LinkShelf"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-[21px] leading-none tracking-tight text-ink">
                  LinkShelf
                </h1>
                <span className="rounded-full border border-border bg-paper px-2 py-0.5 text-[10.5px] font-medium text-ink-secondary">
                  {data.links.length} {data.links.length === 1 ? 'link' : 'links'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => (manualMode ? restoreActiveTabMode() : startManualAdd())}
                title="Add a custom URL"
                className="text-ink-secondary hover:text-ink"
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
                className="gap-1 border-border-strong/70"
              >
                <span>Library</span>
                <ArrowUpRight className="h-3 w-3 text-forest" />
              </Button>
            </div>
          </header>

          {/* Main scrollable body */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3">
            {/* Unified Editorial Save Sheet */}
            {(activeTabInfo.isWebPage || manualMode) && (
              <section className="mb-3.5 shrink-0 overflow-hidden rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(28,31,29,0.04)]">
                {/* Sheet Top Bar */}
                <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-paper/55 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {existingDuplicate ? (
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-forest-soft text-forest">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : activeTabInfo.faviconUrl && !faviconErr && !manualMode ? (
                      <img
                        src={activeTabInfo.faviconUrl}
                        alt=""
                        onError={() => setFaviconErr(true)}
                        className="h-4 w-4 shrink-0 rounded-xs object-contain"
                      />
                    ) : (
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-surface-muted text-ink-secondary">
                        <Globe className="h-3 w-3" />
                      </span>
                    )}

                    <div className="flex min-w-0 items-center gap-1.5 text-xs">
                      <span
                        className={`truncate font-semibold ${
                          existingDuplicate ? 'text-forest' : 'text-ink'
                        }`}
                      >
                        {existingDuplicate
                          ? 'Already on your shelf'
                          : manualMode
                            ? 'Add custom link'
                            : 'Current page'}
                      </span>
                      {!manualMode && (
                        <>
                          <span className="text-ink-muted">·</span>
                          <span className="truncate font-mono text-[10.5px] text-ink-muted">
                            {extractDomain(
                              existingDuplicate ? existingDuplicate.url : activeTabInfo.url
                            )}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {saveFeedback && (
                      <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                        <Check className="h-2.5 w-2.5" />
                        {saveFeedback}
                      </Badge>
                    )}
                    <button
                      type="button"
                      onClick={() => setComposerOpen((o) => !o)}
                      aria-expanded={composerOpen}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink cursor-pointer"
                    >
                      {existingDuplicate && !composerOpen
                        ? 'Edit note'
                        : composerOpen
                          ? 'Collapse'
                          : 'Expand'}
                      {composerOpen ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Seamless Sheet Fields */}
                <AnimatePresence initial={false}>
                  {composerOpen && (
                    <motion.form
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      onSubmit={(e) => handleSaveSubmit(e, false)}
                      className="overflow-hidden divide-y divide-border/60"
                    >
                      {/* URL (manual only) + Seamless Title */}
                      <div className="space-y-1.5 px-3 py-2.5">
                        {manualMode && (
                          <div>
                            <div className="flex items-center gap-2 rounded-md bg-paper/70 px-2 py-1">
                              <Link2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                              <input
                                value={draftUrl}
                                onChange={(e) => {
                                  setDraftUrl(e.target.value);
                                  setUrlError(null);
                                }}
                                placeholder="https://..."
                                className="w-full bg-transparent font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none"
                                autoFocus
                                required
                              />
                            </div>
                            {urlError && (
                              <p className="mt-1 text-[11px] font-medium text-danger">
                                {urlError}
                              </p>
                            )}
                          </div>
                        )}

                        {existingDuplicate && manualMode && (
                          <div className="flex items-center gap-1.5 rounded-md border border-amber/25 bg-amber-soft/75 px-2.5 py-1 text-[11px] font-medium text-amber">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              Duplicate URL detected — saving updates “{existingDuplicate.title}”.
                            </span>
                          </div>
                        )}

                        <input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder="Page title..."
                          aria-label="Page title"
                          className="w-full bg-transparent text-[13px] font-semibold text-ink placeholder:text-ink-muted focus:outline-none"
                        />

                        <textarea
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          onKeyDown={(e) => {
                            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveSubmit();
                            }
                          }}
                          placeholder="Add a personal note — why are you saving this?"
                          rows={2}
                          className="w-full resize-none bg-transparent text-xs leading-relaxed text-ink-secondary placeholder:text-ink-muted focus:outline-none"
                        />
                      </div>

                      {/* Metadata Bar: Collection + Favourite + Tags */}
                      <div className="space-y-1.5 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <Select
                              value={draftCollectionId}
                              onValueChange={setDraftCollectionId}
                            >
                              <SelectTrigger className="h-7 w-auto max-w-[205px] gap-1.5 rounded-md border-border/80 bg-paper/70 px-2 text-[11.5px] font-medium">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor: selectedCollectionObj?.color ?? '#9CA3AF',
                                  }}
                                />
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

                            <button
                              type="button"
                              onClick={() => setCollectionDialogOpen(true)}
                              title="New collection"
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/80 bg-paper/70 text-ink-secondary transition-colors hover:border-border-strong hover:text-ink cursor-pointer"
                            >
                              <FolderPlus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setDraftFavourite((v) => !v)}
                            title={draftFavourite ? 'Favourited' : 'Mark favourite'}
                            aria-label="Mark favourite"
                            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                              draftFavourite
                                ? 'border-forest-border bg-forest-soft text-forest'
                                : 'border-border/80 bg-paper/70 text-ink-secondary hover:border-border-strong hover:text-ink'
                            }`}
                          >
                            <Star
                              className={`h-3 w-3 ${
                                draftFavourite ? 'fill-forest text-forest' : 'text-ink-muted'
                              }`}
                            />
                            <span>{draftFavourite ? 'Starred' : 'Star'}</span>
                          </button>
                        </div>

                        <div className="flex items-start gap-1.5">
                          <Hash className="mt-1.5 h-3 w-3 shrink-0 text-ink-muted" />
                          <div className="min-w-0 flex-1">
                            <TagInput
                              tags={draftTags}
                              onChange={setDraftTags}
                              suggestions={allTags}
                              seamless
                              placeholder="Add tags (comma or Enter)..."
                            />
                          </div>
                        </div>
                      </div>

                      {/* Card Footer Action Strip */}
                      <div className="flex items-center justify-between gap-2 bg-paper/50 px-3 py-2">
                        {existingDuplicate ? (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSaveSubmit(undefined, true)}
                            className="text-[11px] font-medium text-ink-muted transition-colors hover:text-ink cursor-pointer"
                          >
                            Save separate copy
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-ink-muted">
                            <kbd className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[9.5px]">
                              Ctrl+Enter
                            </kbd>{' '}
                            to save
                          </span>
                        )}

                        <Button type="submit" size="sm" disabled={saving} className="h-7.5 px-3 text-xs">
                          <BookmarkCheck className="h-3.5 w-3.5" />
                          {saving
                            ? 'Saving...'
                            : existingDuplicate
                              ? 'Update Link'
                              : 'Save to Shelf'}
                        </Button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </section>
            )}

            {/* Search & Architectural Underline Tabs */}
            <div className="mb-2.5 shrink-0 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <Input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search titles, URLs, notes, tags..."
                  className="h-8.5 pl-8 pr-12 text-xs shadow-[0_1px_2px_rgba(28,31,29,0.03)]"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border bg-paper px-1.5 py-0.5 font-mono text-[9.5px] text-ink-muted">
                    ⌘K
                  </kbd>
                )}
              </div>

              <div className="flex items-center justify-between border-b border-border">
                <nav className="flex items-center gap-4" aria-label="Shelf views">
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
                        className={`relative pb-2 pt-0.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'text-forest'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {tab.label}
                        {active && (
                          <motion.span
                            layoutId="popup-tab-underline"
                            className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-forest"
                            transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          />
                        )}
                      </button>
                    );
                  })}
                </nav>

                {activeTagFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveTagFilter(null)}
                    className="mb-1 inline-flex items-center gap-1 rounded-md border border-forest-border bg-forest-soft px-1.5 py-0.5 text-[10.5px] font-medium text-forest cursor-pointer"
                  >
                    #{activeTagFilter}
                    <X className="h-2.5 w-2.5" />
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
            <div className="flex-1 space-y-2 pb-1">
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
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/60 px-4 py-5 text-center">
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
                className="mx-4 mb-2.5 flex items-center justify-between gap-2 rounded-lg bg-ink px-3 py-2 text-xs text-paper shadow-lg"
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

          {/* Clean Utility Footer (no casual attribution inside popup) */}
          <footer className="flex shrink-0 items-center justify-between border-t border-border bg-surface/80 px-4 py-2 text-[10.5px] text-ink-muted">
            <span>Local-first · Private</span>
            <button
              type="button"
              onClick={() => openLibraryPage('#health')}
              className="font-medium text-forest hover:underline cursor-pointer"
            >
              Link Health &amp; Backup →
            </button>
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
