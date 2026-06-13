import { useEffect, useRef, useState } from 'react';
import { useVirtualizer, type VirtualItem } from '@tanstack/react-virtual';

/**
 * The app shell scrolls `.main` (marked `data-scroll-root`), not the document.
 * Heuristic overflow-walking is a trap here: `.table-wrap`'s `overflow-x: auto`
 * computes `overflow-y: auto` too, and it grows with the table.
 */
function findScrollRoot(el: HTMLElement | null): HTMLElement {
  return el?.closest<HTMLElement>('[data-scroll-root]') ?? document.documentElement;
}

export interface VirtualRows {
  bodyRef: React.RefObject<HTMLTableSectionElement | null>;
  items: VirtualItem[];
  padTop: number;
  padBottom: number;
  measureElement: (el: HTMLElement | null) => void;
}

/**
 * Window a long `<table>` body to the rows near the viewport. The API has no
 * pagination, so range tables can be thousands of rows; only the visible slice
 * enters the DOM while spacer `<tr>`s preserve scroll height and table
 * semantics (docs/performance-audit.md F3). Anchors to the shell scroll root so
 * one document scrollbar still drives everything.
 */
export function useVirtualRows(count: number, estimateRowPx: number): VirtualRows {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [listOffset, setListOffset] = useState(0);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const parent = findScrollRoot(body);
    setScroller(parent);
    setListOffset(
      body.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop,
    );
  }, []);

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller,
    estimateSize: () => estimateRowPx,
    overscan: 10,
    scrollMargin: listOffset,
  });

  const items = virtualizer.getVirtualItems();
  const first = items[0];
  const last = items[items.length - 1];
  const padTop = first ? first.start - virtualizer.options.scrollMargin : 0;
  const padBottom = last
    ? virtualizer.getTotalSize() - (last.end - virtualizer.options.scrollMargin)
    : 0;

  return { bodyRef, items, padTop, padBottom, measureElement: virtualizer.measureElement };
}
