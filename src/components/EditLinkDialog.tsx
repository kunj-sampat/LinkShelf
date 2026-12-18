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
import type { Collection, LinkShelfSettings, SavedLink } from '@/types/linkshelf';
import { ensureHttpProtocol, isValidUserUrl, normalizeUrl } from '@/lib/url';

interface EditLinkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  link: SavedLink | null;
  collections: Collection[];
  allTags: string[];
  existingLinks: SavedLink[];
  settings: LinkShelfSettings;
  onSave: (
    id: string,
    patch: {
      url: string;
      title: string;
      note: string;
      collectionId: string | null;
      tags: string[];
      isFavourite: boolean;
    }
  ) => Promise<unknown>;
}

export function EditLinkDialog({
  open,
  onOpenChange,
  link,
  collections,
  allTags,
  existingLinks,
  settings,
  onSave,
}: EditLinkDialogProps) {
  const [url, setUrl] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [note, setNote] = React.useState('');
  const [collectionId, setCollectionId] = React.useState<string>('__unsorted__');
  const [tags, setTags] = React.useState<string[]>([]);
  const [isFavourite, setIsFavourite] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (link && open) {
      setUrl(link.url);
      setTitle(link.title);
      setNote(link.note);
      setCollectionId(link.collectionId ?? '__unsorted__');
      setTags(link.tags);
      setIsFavourite(link.isFavourite);
      setError(null);
    }
  }, [link, open]);

  const duplicateMatch = React.useMemo(() => {
    if (!link || !url.trim()) return undefined;
    const candidate = normalizeUrl(ensureHttpProtocol(url), settings);
    return existingLinks.find((l) => l.id !== link.id && l.normalizedUrl === candidate);
  }, [existingLinks, link, settings, url]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link) return;
    const preparedUrl = ensureHttpProtocol(url);
    if (!isValidUserUrl(preparedUrl)) {
      setError('Please enter a valid web URL (e.g. https://example.com).');
      return;
    }

    setSaving(true);
    try {
      await onSave(link.id, {
        url: preparedUrl,
        title: title.trim() || preparedUrl,
        note: note.trim(),
        collectionId: collectionId === '__unsorted__' ? null : collectionId,
        tags,
        isFavourite,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit saved link</DialogTitle>
          <DialogDescription>
            Refine the title, URL, personal context note, collection, or tags.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Page title"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">URL</label>
            <Input
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
              placeholder="https://..."
              className="font-mono text-xs"
              required
            />
            {duplicateMatch && (
              <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-amber">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Matches another saved link: “{duplicateMatch.title}”
              </p>
            )}
            {error && <p className="mt-1 text-[11px] font-medium text-danger">{error}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">
              Why you saved this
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
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
