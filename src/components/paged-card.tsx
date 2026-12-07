"use client";

import { ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface CardPage {
  label: string; // shown in the header, e.g. "2026" or "Current"
  meta?: string; // small muted text beside the label, e.g. "2 items"
  content: ReactNode;
}

// Every paged card on the site shares this height so the sections look uniform.
export const PAGED_CARD_BODY_HEIGHT = "19rem";
const SWIPE_THRESHOLD = 50;

/**
 * Rounded card that pages through content: header arrows, swipe on touch,
 * two-finger swipe on a trackpad, click-and-drag with a mouse, left/right keys, and dots. The body has a fixed height and scrolls if a
 * page holds more than fits.
 */
export function PagedCard({
  pages,
  ariaLabel,
  prevLabel = "Previous",
  nextLabel = "Next",
  bodyHeight = PAGED_CARD_BODY_HEIGHT,
  peekItems,
}: {
  pages: CardPage[];
  ariaLabel: string;
  prevLabel?: string;
  nextLabel?: string;
  // "auto" sizes the body to the tallest page so pages don't jump and nothing is left blank.
  // "first" sizes it to the first page; longer pages scroll inside that height.
  bodyHeight?: string;
  // With bodyHeight "first": show only this many items of the first page; every page
  // is cut to that same height and scrolls to reveal the rest.
  peekItems?: number;
}) {
  const [page, setPage] = useState(0);
  const [peekHeight, setPeekHeight] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  // Trackpad (horizontal wheel) swipes
  const wheel = useRef({ accum: 0, lastAt: 0, lockedUntil: 0 });
  // Mouse click-and-drag
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const last = pages.length - 1;
  const goTo = (p: number) => setPage(Math.min(last, Math.max(0, p)));
  const current = pages[page];
  if (!current) return null;

  const arrow =
    "p-1 rounded-full text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-25 disabled:hover:bg-transparent transition-colors";

  return (
    <div
      className="paged-card rounded-2xl border border-zinc-200 bg-white/60 overflow-hidden overscroll-x-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/40"
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") goTo(page + 1);
        if (e.key === "ArrowLeft") goTo(page - 1);
      }}
      onTouchStart={(e) => {
        const t = e.changedTouches[0];
        start.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.current.x;
        const dy = t.clientY - start.current.y;
        // Only mostly-horizontal gestures page; vertical scrolling still works
        if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
          goTo(dx < 0 ? page + 1 : page - 1);
        }
        start.current = null;
      }}
      onWheel={(e) => {
        // Two-finger sideways swipe on a trackpad (or shift+scroll on a mouse)
        const dx = e.deltaX !== 0 ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        if (Math.abs(dx) <= Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
        const now = Date.now();
        const w = wheel.current;
        if (now < w.lockedUntil) return; // one page per gesture
        if (now - w.lastAt > 200) w.accum = 0;
        w.lastAt = now;
        w.accum += dx;
        if (Math.abs(w.accum) > 60) {
          goTo(w.accum > 0 ? page + 1 : page - 1);
          w.accum = 0;
          w.lockedUntil = now + 650;
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        drag.current = { x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (!d.moved && Math.abs(e.clientX - d.x) > 8) {
          d.moved = true;
          window.getSelection()?.removeAllRanges();
        }
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d || !d.moved) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        suppressClick.current = true; // a drag shouldn't also open a link
        // Clear it right after this gesture's click (if any) so later clicks work normally
        setTimeout(() => {
          suppressClick.current = false;
        }, 0);
        if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
          goTo(dx < 0 ? page + 1 : page - 1);
        }
      }}
      onPointerLeave={() => {
        drag.current = null;
      }}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.preventDefault();
          e.stopPropagation();
          suppressClick.current = false;
        }
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {pages.length > 1 ? (
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-200">
          <button type="button" onClick={() => goTo(page - 1)} disabled={page === 0} aria-label={prevLabel} className={arrow}>
            <ChevronLeft size={16} />
          </button>
          <p className="font-serif text-base tracking-wide text-zinc-900" aria-live="polite">
            {current.label}
            {current.meta && <span className="ml-2 text-xs text-zinc-400">{current.meta}</span>}
          </p>
          <button type="button" onClick={() => goTo(page + 1)} disabled={page === last} aria-label={nextLabel} className={arrow}>
            <ChevronRight size={16} />
          </button>
        </div>
      ) : null}

      {bodyHeight === "first" && peekItems ? (
        // Height of the first page's first `peekItems` items; the rest scrolls into view
        <ScrollBody
          key={page}
          className="relative -mb-px" // relative: items are measured from its top
          height={peekHeight}
          peekItems={peekItems}
          onMeasure={page === 0 ? setPeekHeight : undefined}
        >
          {current.content}
        </ScrollBody>
      ) : bodyHeight === "first" ? (
        // The first page stays in the flow (hidden when another page is showing) so it
        // fixes the height; any other page is laid over it and scrolls if it's longer.
        <div className="relative -mb-px">
          <div className={page === 0 ? "" : "invisible"} aria-hidden={page !== 0}>
            {pages[0].content}
          </div>
          {page !== 0 && (
            <ScrollBody key={page} className="absolute inset-0">
              {current.content}
            </ScrollBody>
          )}
        </div>
      ) : bodyHeight === "auto" ? (
        // Stack every page in one grid cell: the cell takes the tallest page's height,
        // and only the current page is visible.
        // -mb-px: a full page's last item line merges with the line above the dots
        <div className="grid -mb-px">
          {pages.map((p, i) => (
            <div
              key={i}
              className={`[grid-area:1/1] ${i === page ? "" : "invisible"}`}
              aria-hidden={i !== page}
            >
              {p.content}
            </div>
          ))}
        </div>
      ) : (
        <div
          key={page}
          className="overflow-y-auto overscroll-contain -mb-px"
          style={{ height: bodyHeight }}
        >
          {current.content}
        </div>
      )}

      {pages.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 py-2.5 border-t border-zinc-200">
          {pages.map((p, i) => (
            <button
              key={`${p.label}-${i}`}
              type="button"
              onClick={() => goTo(i)}
              aria-label={p.label}
              aria-current={i === page}
              title={p.label}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === page ? "w-5 bg-amber-600" : "w-1.5 bg-zinc-300 hover:bg-zinc-400"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Vertical scroller that fades its bottom edge while there's more to scroll to.
 * With onMeasure, it reports the height of its first `peekItems` items (the
 * children of its content's top element) so the card can be cut to that size.
 */
function ScrollBody({
  children,
  className = "",
  height,
  peekItems,
  onMeasure,
}: {
  children: ReactNode;
  className?: string;
  height?: number | null;
  peekItems?: number;
  onMeasure?: (h: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const update = () => {
    const el = ref.current;
    if (el) setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  };

  // Measure before paint so the card never flashes at full height
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
    const measure = () => {
      if (!onMeasure || !peekItems) return;
      const list = el.firstElementChild;
      const items = list ? (Array.from(list.children) as HTMLElement[]) : [];
      if (items.length === 0) return;
      const last = items[Math.min(peekItems, items.length) - 1];
      onMeasure(last.offsetTop + last.offsetHeight);
    };
    measure();
    check();
    // Re-measure when the width changes (text rewraps) or the content changes
    const ro = new ResizeObserver(() => {
      measure();
      check();
    });
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [onMeasure, peekItems]);

  const fade = "linear-gradient(to bottom, black calc(100% - 2.5rem), transparent)";
  return (
    <div
      ref={ref}
      onScroll={update}
      className={`overflow-y-auto overscroll-contain ${className}`}
      style={{
        ...(height ? { height } : {}),
        ...(more ? { maskImage: fade, WebkitMaskImage: fade } : {}),
      }}
    >
      {children}
    </div>
  );
}
