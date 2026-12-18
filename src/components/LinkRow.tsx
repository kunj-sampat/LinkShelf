import * as React from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Hash,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { HealthBadge } from '@/components/HealthBadge';
import type { Collection, SavedLink } from '@/types/linkshelf';
import { cn, formatRelativeDate } from '@/lib/utils';

interface LinkRowProps {
  link: SavedLink;
  collection?: Collection;
  compact?: boolean;
  onToggleFavourite: (link: SavedLink) => void;
  onEdit: (link: SavedLink) => void;
  onDelete: (link: SavedLink) => void;
  onTagClick?: (tag: string) => void;
  onOpenUrl?: (url: string) => void;
}

export function LinkRow({
  link,
  collection,
  compact = false,
  onToggleFavourite,
  onEdit,
  onDelete,
  onTagClick,
  onOpenUrl,
}: LinkRowProps) {
  const [copied, setCopied] = React.useState(false);
  const [faviconError, setFaviconError] = React.useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleOpen = () => {
    if (onOpenUrl) {
      onOpenUrl(link.url);
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      void chrome.tabs.create({ url: link.url });
    } else {
      window.open(link.url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={cn(
        'group relative rounded-xl border border-border bg-surface transition-colors hover:border-border-strong',
        compact ? 'p-2.5' : 'p-3.5'
      )}
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-paper">
          {link.faviconUrl && !faviconError ? (
            <img
              src={link.faviconUrl}
              alt=""
              className="h-3.5 w-3.5 rounded-xs object-contain"
              onError={() => setFaviconError(true)}
            />
          ) : (
            <Globe className="h-3.5 w-3.5 text-ink-muted" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={handleOpen}
              className="text-left text-[13px] font-semibold leading-snug text-ink hover:text-forest transition-colors line-clamp-1 cursor-pointer"
              title={link.title}
            >
              {link.title}
            </button>

            <div className="flex shrink-0 items-center gap-0.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={handleCopy}
                    aria-label="Copy URL"
                    className="h-6 w-6 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-forest" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{copied ? 'Copied' : 'Copy URL'}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={handleOpen}
                    aria-label="Open link"
                    className="h-6 w-6 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open in new tab</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onEdit(link)}
                    aria-label="Edit link"
                    className="h-6 w-6 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    size="icon-sm"
                    onClick={() => onDelete(link)}
                    aria-label="Delete link"
                    className="h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Delete</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onToggleFavourite(link)}
                    aria-label={link.isFavourite ? 'Remove from favourites' : 'Mark as favourite'}
                    className={cn(
                      'h-6 w-6',
                      link.isFavourite
                        ? 'text-forest hover:text-forest'
                        : 'text-ink-muted opacity-70 group-hover:opacity-100'
                    )}
                  >
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        link.isFavourite && 'fill-forest text-forest'
                      )}
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {link.isFavourite ? 'Favourited' : 'Favourite'}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
            <span className="truncate max-w-[190px] font-mono text-[10.5px]">{link.domain}</span>
            <span>·</span>
            <span>{formatRelativeDate(link.createdAt)}</span>
            {collection && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: collection.color }}
                  />
                  {collection.name}
                </span>
              </>
            )}
            <HealthBadge health={link.health} compact={compact} />
          </div>

          {link.note && (
            <p
              className={cn(
                'mt-1.5 rounded-md border-l-2 border-forest-border bg-paper/80 px-2 py-1 text-xs leading-relaxed text-ink-secondary',
                compact ? 'line-clamp-2' : 'line-clamp-3'
              )}
            >
              {link.note}
            </p>
          )}

          {link.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {link.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick?.(tag)}
                  className="inline-flex items-center gap-0.5 rounded-md border border-border bg-paper px-1.5 py-0.5 text-[10.5px] font-medium text-ink-secondary transition-colors hover:border-forest-border hover:bg-forest-soft hover:text-forest cursor-pointer"
                >
                  <Hash className="h-2.5 w-2.5 opacity-60" />
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.article>
  );
}
