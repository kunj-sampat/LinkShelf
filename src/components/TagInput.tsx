import * as React from 'react';
import { Hash, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TagInputProps {
  tags: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  compact?: boolean;
  seamless?: boolean;
  id?: string;
}

export function TagInput({
  tags,
  onChange,
  suggestions = [],
  placeholder = 'Add tags (Enter or comma)...',
  compact = false,
  seamless = false,
  id,
}: TagInputProps) {
  const [draft, setDraft] = React.useState('');
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const addTagsFromRaw = (raw: string) => {
    const parts = raw
      .split(',')
      .map((part) => part.trim().replace(/^#+/, '').toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) {
      setDraft('');
      return;
    }
    const next = [...tags];
    for (const part of parts) {
      if (!next.includes(part)) {
        next.push(part);
      }
    }
    onChange(next);
    setDraft('');
  };

  const handleDraftChange = (value: string) => {
    if (value.includes(',')) {
      const segments = value.split(',');
      const trailing = segments.pop() ?? '';
      const complete = segments.join(',');
      if (complete.trim()) {
        addTagsFromRaw(complete);
      }
      setDraft(trailing);
      return;
    }
    setDraft(value);
  };

  const removeTag = (tagToRemove: string) => {
    onChange(tags.filter((t) => t !== tagToRemove));
  };

  const filteredSuggestions = React.useMemo(() => {
    const q = draft.trim().toLowerCase();
    return suggestions
      .filter((s) => !tags.includes(s) && (!q || s.includes(q)))
      .slice(0, 6);
  }, [draft, suggestions, tags]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (draft.trim()) {
        addTagsFromRaw(draft);
      }
    } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  return (
    <div className="relative">
      <div
        onClick={() => inputRef.current?.focus()}
        className={cn(
          'flex flex-wrap items-center gap-1.5 transition-colors cursor-text',
          seamless
            ? 'min-h-[28px] bg-transparent py-0.5 px-0'
            : 'rounded-lg border border-border bg-surface px-2.5 focus-within:border-forest focus-within:ring-2 focus-within:ring-forest/15',
          !seamless && (compact ? 'min-h-[34px] py-1' : 'min-h-[38px] py-1.5')
        )}
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-md border border-forest-border bg-forest-soft px-1.5 py-0.5 text-[11px] font-medium text-forest"
          >
            <Hash className="h-2.5 w-2.5 opacity-60" />
            <span>{tag}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeTag(tag);
              }}
              aria-label={`Remove tag ${tag}`}
              className="rounded-xs p-0.5 text-forest/70 hover:bg-forest/10 hover:text-forest cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => handleDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            if (draft.trim()) {
              addTagsFromRaw(draft);
            }
            setTimeout(() => setFocused(false), 120);
          }}
          placeholder={tags.length === 0 ? placeholder : 'Add tag...'}
          className="min-w-[96px] flex-1 bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none"
        />
      </div>

      {focused && filteredSuggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1.5 shadow-md">
          <span className="w-full px-1 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
            Suggestions
          </span>
          {filteredSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addTagsFromRaw(s);
              }}
              className="inline-flex items-center gap-0.5 rounded-md border border-border bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:border-forest-border hover:bg-forest-soft hover:text-forest cursor-pointer"
            >
              <Hash className="h-2.5 w-2.5 opacity-60" />
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
