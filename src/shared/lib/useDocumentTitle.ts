import { useEffect } from 'react';

const SUFFIX = 'WindGuard';

/** Per-route document titles: "Overview · WindGuard". */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} · ${SUFFIX}` : SUFFIX;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
