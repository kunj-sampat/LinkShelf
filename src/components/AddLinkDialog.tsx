import * as React from 'react';
import { AlertCircle, Star } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TagInput } from '@/components/TagInput';
import type { Collection, LinkShelfSettings, SavedLink, SaveLinkInput } from '@/types/linkshelf';
import { ensureHttpProtocol, isValidUserUrl, normalizeUrl } from '@/lib/url';

interface AddLinkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collections: Collection[];
  allTags: string[];
  existingLinks: SavedLink[];
  settings: LinkShelfSettings;
  defaultCollectionId?: string | null;
  onSave: (
    input: SaveLinkInput,
    options?: { updateIfDuplicate?: boolean; allowDuplicate?: boolean }
  ) => Promise<unknown>;
}

export function AddLinkDialog({
  open,
  onOpenChange,
  collections,
  allTags,
  existingLinks,
  settings,
  defaultCollectionId = null,
  onSave,
}: AddLinkDialogProps) {
  const [url, setUrl] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [note, setNote] = React.useState('');
  const [collectionId, setCollectionId] = React.useState<string>('__unsorted__');
  const [tags, setTags] = React.useState<string[]>([]);
  const [isFavourite, setIsFavourite] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setUrl('');
      setTitle('');
      setNote('');
      setCollectionId(defaultCollectionId ?? '__unsorted__');
      setTags([]);
      setIsFavourite(false);
      setError(null);
    }
  }, [defaultCollectionId, open]);

  const duplicateMatch = React.useMemo(() => {
    if (!url.trim()) return undefined;
    const candidate = normalizeUrl(ensureHttpProtocol(url), settings);
    return existingLinks.find((l) => l.normalizedUrl === candidate);
  }, [existingLinks, settings, url]);

  const handleSubmit = async (e: React.FormEvent, allowDuplicate = false) => {
    e.preventDefault();
    const preparedUrl = ensureHttpProtocol(url);
    if (!isValidUserUrl(preparedUrl)) {
      setError('Please enter a valid web URL (e.g. https://example.com).');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          url: preparedUrl,
          title: title.trim() || preparedUrl,
          note: note.trim(),
          collectionId: collectionId === '__unsorted__' ? null : collectionId,
          tags,
          isFavourite,
        },
        {
          updateIfDuplicate: !allowDuplicate,
          allowDuplicate,
        }
      );
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Save a link to LinkShelf</DialogTitle>
          <DialogDescription>
            Store a webpage URL with a personal note explaining why it matters.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e, false)} className="mt-3 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">URL</label>
            <Input
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
              placeholder="https://example.com/article"
              className="font-mono text-xs"
              autoFocus
              required
            />
            {duplicateMatch && (
              <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-amber/25 bg-amber-soft/70 px-2.5 py-1.5 text-[11px] font-medium text-amber">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Duplicate detected: “{duplicateMatch.title}”. Saving will update it unless saved as a separate copy.
                </span>
              </div>
            )}
            {error && <p className="mt-1 text-[11px] font-medium text-danger">{error}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Readable page title"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Why are you saving this?
            </label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add personal context, key takeaway, or reminder..."
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Collection
              </label>
              <Select value={collectionId} onValueChange={setCollectionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Unsorted" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__unsorted__">Unsorted</SelectItem>
                  {collections.map((col) => (
                    <SelectItem key={col.id} value={col.id}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: col.color }}
                        />
                        {col.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col justify-end">
              <Button
                type="button"
                variant={isFavourite ? 'soft' : 'outline'}
                onClick={() => setIsFavourite((v) => !v)}
                className="w-full justify-center"
              >
                <Star
                  className={`h-3.5 w-3.5 ${isFavourite ? 'fill-forest text-forest' : 'text-ink-muted'}`}
                />
                {isFavourite ? 'Favourited' : 'Mark Favourite'}
              </Button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Tags</label>
            <TagInput tags={tags} onChange={setTags} suggestions={allTags} />
          </div>

          <DialogFooter>
            {duplicateMatch && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={(e) => void handleSubmit(e, true)}
              >
                Save separate copy
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : duplicateMatch ? 'Update existing' : 'Save link'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
