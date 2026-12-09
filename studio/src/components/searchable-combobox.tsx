import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { filterOptions } from "@/lib/namespace-scope";

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string;
};

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  className?: string;
  triggerClassName?: string;
  listMaxHeight?: number;
  footer?: React.ReactNode;
  /** Show explicit search affordance (focuses filter input) */
  showSearchButton?: boolean;
};

const ROW_H = 36;
const VIRTUAL_PAD = 4;

export function SearchableCombobox({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  disabled,
  loading,
  error,
  emptyMessage = "No matches",
  className,
  triggerClassName,
  listMaxHeight = 280,
  footer,
  showSearchButton = true,
}: Props) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => filterOptions(options, query), [options, query]);

  const useVirtual = filtered.length > 80;
  const visibleCount = Math.ceil(listMaxHeight / ROW_H) + VIRTUAL_PAD;
  const startIdx = useVirtual ? Math.max(0, Math.floor(scrollTop / ROW_H) - 1) : 0;
  const endIdx = useVirtual
    ? Math.min(filtered.length, startIdx + visibleCount)
    : filtered.length;
  const slice = filtered.slice(startIdx, endIdx);
  const totalHeight = filtered.length * ROW_H;

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    setScrollTop(0);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, close]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
    setScrollTop(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [query]);

  const selectIndex = (idx: number) => {
    const opt = filtered[idx];
    if (!opt) return;
    onValueChange(opt.value);
    close();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      selectIndex(activeIndex);
    }
  };

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current;
    const rowTop = activeIndex * ROW_H;
    if (rowTop < el.scrollTop) el.scrollTop = rowTop;
    else if (rowTop + ROW_H > el.scrollTop + listMaxHeight) {
      el.scrollTop = rowTop + ROW_H - listMaxHeight;
    }
  }, [activeIndex, open, listMaxHeight]);

  return (
    <div ref={rootRef} className={cn("relative min-w-0", className)} onKeyDown={onKeyDown}>
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={`${id}-listbox`}
        className={cn(
          "flex h-8 w-full items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-transparent px-2 text-left text-xs hover:bg-[var(--color-accent)] disabled:opacity-50",
          triggerClassName,
        )}
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        <span className="min-w-0 truncate">
          {loading ? "Loading…" : selected?.label ?? placeholder}
        </span>
        {loading ? (
          <Loader2 className="h-3 w-3 shrink-0 animate-spin opacity-70" />
        ) : (
          <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
        )}
      </button>

      {open ? (
        <div
          className="absolute z-50 mt-1 w-full min-w-[14rem] max-w-[min(100vw-2rem,28rem)] rounded-md border border-[var(--color-border)] bg-[var(--color-card)] shadow-lg"
          role="presentation"
        >
          <div className="flex items-center gap-1 border-b border-[var(--color-border)] p-1.5">
            <Search className="ml-1 h-3.5 w-3.5 shrink-0 opacity-60" />
            <input
              ref={inputRef}
              type="search"
              className="min-w-0 flex-1 bg-transparent py-1 text-xs outline-none"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={searchPlaceholder}
            />
            {showSearchButton ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2"
                onClick={() => inputRef.current?.focus()}
              >
                Search
              </Button>
            ) : null}
          </div>

          {error ? (
            <p className="px-2 py-2 text-xs text-[var(--color-destructive)]">{error}</p>
          ) : null}

          <div
            id={`${id}-listbox`}
            ref={listRef}
            role="listbox"
            className="overflow-y-auto overscroll-contain p-1"
            style={{ maxHeight: listMaxHeight }}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          >
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-xs text-[var(--color-muted-foreground)]">
                {loading ? "Loading…" : emptyMessage}
              </p>
            ) : useVirtual ? (
              <div style={{ height: totalHeight, position: "relative" }}>
                {slice.map((opt, i) => {
                  const idx = startIdx + i;
                  const active = idx === activeIndex;
                  const selectedRow = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selectedRow}
                      className={cn(
                        "absolute left-0 right-0 flex w-full flex-col rounded px-2 py-1.5 text-left text-xs",
                        active && "bg-[var(--color-accent)]",
                        selectedRow && "font-medium",
                      )}
                      style={{ top: idx * ROW_H, height: ROW_H }}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectIndex(idx)}
                    >
                      <span className="flex items-center gap-1 truncate">
                        {selectedRow ? <Check className="h-3 w-3 shrink-0 text-emerald-600" /> : null}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {opt.description ? (
                        <span className="truncate text-[10px] text-[var(--color-muted-foreground)]">
                          {opt.description}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const selectedRow = opt.value === value;
                const active = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selectedRow}
                    className={cn(
                      "flex w-full flex-col rounded px-2 py-1.5 text-left text-xs",
                      active && "bg-[var(--color-accent)]",
                      selectedRow && "font-medium",
                    )}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectIndex(idx)}
                  >
                    <span className="flex items-center gap-1 truncate">
                      {selectedRow ? <Check className="h-3 w-3 shrink-0 text-emerald-600" /> : null}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {opt.description ? (
                      <span className="truncate text-[10px] text-[var(--color-muted-foreground)]">
                        {opt.description}
                      </span>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
          {footer ? (
            <div className="border-t border-[var(--color-border)] px-2 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}