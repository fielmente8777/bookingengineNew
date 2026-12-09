"use client";

/**
 * Our own dropdown, used instead of the browser's <select> so it looks the same on every
 * device and inside the navy cards. A button opens a list under it (or above it when there
 * isn't room below). Long lists get a search box.
 *
 * Keyboard: ↑ ↓ move, Enter or Space picks, Escape closes, Home / End jump, typing a letter
 * jumps to the first option starting with it. The list uses position: fixed, so it isn't cut
 * off inside scrolling windows, and it stays in the DOM tree of the field, so a pop-up around
 * it (the guest picker) doesn't treat a click in the list as a click outside.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
  /** a small picture before the label (a flag) */
  icon?: ReactNode;
  /** muted text at the right of the row (a dialling code) */
  hint?: string;
  /** what the closed field shows, when shorter than the label (flag + "+91") */
  short?: ReactNode;
  /** extra words the search matches ("+91", "IN") */
  keywords?: string;
}

/** Callers read `e.target.value`, the same as with a native select. */
export type SelectChange = { target: { value: string } };

/** Lists longer than this get a search box. */
const SEARCH_FROM = 10;
const MENU_MAX = 280;
const GAP = 6;

export function Select({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  invalid,
  describedBy,
  ariaLabel,
  className,
  menuMinWidth,
  width = "w-full",
  searchPlaceholder = "Search",
}: {
  /** Tailwind width class for the button (default full width). */
  width?: string;
  id?: string;
  value: string;
  options: SelectOption[];
  onChange?: (e: SelectChange) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  ariaLabel?: string;
  className?: string;
  /** The list may be wider than a narrow button (the phone code). */
  menuMinWidth?: number;
  searchPlaceholder?: string;
}) {
  const listId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);

  const selected = options.find((o) => o.value === value);
  const searchable = options.length > SEARCH_FROM;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ""} ${o.keywords ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const close = useCallback((focusButton = true) => {
    setOpen(false);
    setQuery("");
    if (focusButton) button.current?.focus();
  }, []);

  // Place the list under the button, or above it when the space below is too small.
  const measure = useCallback(() => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.max(r.width, menuMinWidth ?? 0);
    const left = Math.min(r.left, window.innerWidth - width - 8);
    const below = window.innerHeight - r.bottom - GAP - 8;
    const above = r.top - GAP - 8;
    if (below >= Math.min(MENU_MAX, 200) || below >= above) {
      setPlace({ left, width, top: r.bottom + GAP, maxHeight: Math.min(MENU_MAX, below) });
    } else {
      setPlace({ left, width, bottom: window.innerHeight - r.top + GAP, maxHeight: Math.min(MENU_MAX, above) });
    }
  }, [menuMinWidth]);

  function openList() {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    measure();
    setOpen(true);
  }

  function choose(o: SelectOption | undefined) {
    if (!o) return;
    if (o.value !== value) onChange?.({ target: { value: o.value } });
    close();
  }


  useEffect(() => {
    if (!open) return;
    // scrolling the page or a window around the field moves the button: follow it
    // (scrolling inside the list itself doesn't)
    const onScroll = (e: Event) => {
      if (!list.current?.parentElement?.contains(e.target as Node)) measure();
    };
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    (searchable ? search.current : list.current)?.focus({ preventScroll: true });
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!button.current?.contains(t) && !list.current?.parentElement?.contains(t)) close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, searchable, close]);

  // keep the highlighted option in view
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function onKeys(e: KeyboardEvent) {
    const last = shown.length - 1;
    const move = (i: number) => {
      e.preventDefault();
      setActive(Math.max(0, Math.min(last, i)));
    };
    if (e.key === "ArrowDown") return move(active + 1);
    if (e.key === "ArrowUp") return move(active - 1);
    if (e.key === "Home") return move(0);
    if (e.key === "End") return move(last);
    if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      return choose(shown[active]);
    }
    if (e.key === "Escape") {
      // only the list closes, not a window around it
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    if (e.key === "Tab") return close(false);
    if (!searchable && e.key.length === 1 && /\S/.test(e.key)) {
      const i = shown.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) move(i);
    }
  }

  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (open) return onKeys(e);
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openList();
          }
        }}
        className={cn(
          "flex min-h-11 items-center gap-2 rounded-lg border bg-field px-3.5 text-left text-[14px] outline-none transition-colors",
          "focus-visible:border-primary disabled:bg-chip disabled:text-hint",
          width,
          open ? "border-primary" : invalid ? "border-danger-text" : "border-line hover:border-body/40",
          className,
        )}
      >
        {selected?.short ? (
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-title">{selected.short}</span>
        ) : (
          <span className={cn("flex min-w-0 flex-1 items-center gap-2 truncate", selected ? "text-title" : "text-hint")}>
            {selected?.icon}
            <span className="truncate">{selected?.label ?? placeholder ?? ""}</span>
          </span>
        )}
        <Icon name="chevron-down" size={16} className={cn("shrink-0 text-hint transition-transform", open && "rotate-180")} />
      </button>

      {open && place ? (
        <div
          className="ez-fade-in fixed z-[70] flex flex-col overflow-hidden rounded-lg border border-line bg-card shadow-[0_16px_40px_-12px_rgba(2,12,36,0.3)]"
          style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }}
        >
          {searchable ? (
            <div className="border-b border-line-soft p-2">
              <div className="flex items-center gap-2 rounded-md bg-chip px-2.5">
                <Icon name="search" size={14} className="shrink-0 text-hint" />
                <input
                  ref={search}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onKeys}
                  placeholder={searchPlaceholder}
                  aria-controls={listId}
                  aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
                  className="min-h-9 w-full bg-transparent text-[14px] text-title outline-none placeholder:text-hint focus-visible:outline-none"
                />
              </div>
            </div>
          ) : null}
          <ul
            ref={list}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
            onKeyDown={onKeys}
            className="min-h-0 flex-1 overflow-y-auto p-1 outline-none"
          >
            {shown.length === 0 ? <li className="px-3 py-2.5 text-[13px] text-muted">No matches</li> : null}
            {shown.map((o, i) => {
              const isSelected = o.value === value;
              return (
                <li
                  key={o.value}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActive(i)}
                  // mousedown so the list doesn't lose focus first
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(o);
                  }}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-[14px]",
                    i === active ? "bg-primary-soft" : "",
                    isSelected ? "font-medium text-link" : "text-title",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {o.icon}
                    <span className="truncate">{o.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {o.hint ? <span className="text-[13px] font-normal text-muted tabular-nums">{o.hint}</span> : null}
                    {isSelected ? <Icon name="check" size={15} /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}
