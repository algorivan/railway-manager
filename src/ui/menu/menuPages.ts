import { useCallback, useEffect, useRef, useState } from 'react';

export type MenuPageId =
  | 'new_mode'
  | 'new_station'
  | 'new_profile'
  | 'saves'
  | 'cloud'
  | 'gallery'
  | 'guidebook'
  | 'options';

export interface MenuLayer {
  id: MenuPageId;
  /** Sliding out. It is no longer part of the open pages and is dropped when the slide ends. */
  leaving: boolean;
}

/** How long one page takes to slide in or out. The styles read it from --mm-slide-ms. */
export const MENU_SLIDE_MS = 340;

export function openPageIds(layers: MenuLayer[]): MenuPageId[] {
  return layers.filter((l) => !l.leaving).map((l) => l.id);
}

/**
 * Layers to draw so that `next` becomes the open pages, bottom first. Only the page the player was
 * looking at slides out. Pages hidden underneath it are dropped at once.
 */
export function showPages(layers: MenuLayer[], next: MenuPageId[], animate = true): MenuLayer[] {
  const shown = next.map((id) => ({ id, leaving: false }));
  if (!animate) return shown;
  const top = layers.filter((l) => !l.leaving).at(-1);
  const leaving = layers
    .filter((l) => (l.leaving || l === top) && !next.includes(l.id))
    .map((l) => ({ id: l.id, leaving: true }));
  return [...shown, ...leaving];
}

function pagesInHistory(state: unknown): MenuPageId[] {
  const pages = (state as { menuPages?: MenuPageId[] } | null)?.menuPages;
  return Array.isArray(pages) ? pages : [];
}

/** For the Android app, where the hardware back button does not reach the browser history */
export function closeTopMenuPage(): boolean {
  if (pagesInHistory(window.history.state).length === 0) return false;
  window.history.back();
  return true;
}

/**
 * Pages opened from the title screen. Each one is a browser history entry, so the back button or
 * back gesture of the phone returns to the previous page instead of closing the installed app.
 */
export function useMenuPages(still: boolean) {
  const [view, setView] = useState<{ layers: MenuLayer[]; instant: boolean }>({
    layers: [],
    instant: false,
  });
  const goingBackRef = useRef(false);

  const show = useCallback(
    (next: MenuPageId[], alreadyAnimated = false) => {
      const instant = still || alreadyAnimated;
      setView((cur) => ({ layers: showPages(cur.layers, next, !instant), instant }));
    },
    [still]
  );

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      goingBackRef.current = false;
      // Some browsers slide the page themselves during a back swipe. Do not slide it twice.
      show(pagesInHistory(e.state), e.hasUAVisualTransition === true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [show]);

  useEffect(() => {
    // After a reload the entry is still there, but the menu starts without open pages
    if (pagesInHistory(window.history.state).length > 0) window.history.replaceState(null, '');
    return () => {
      const depth = pagesInHistory(window.history.state).length;
      if (depth > 0) window.history.go(-depth);
    };
  }, []);

  const open = (...pages: MenuPageId[]) => {
    const next = openPageIds(view.layers);
    for (const page of pages) {
      next.push(page);
      window.history.pushState({ menuPages: [...next] }, '');
    }
    show(next);
  };

  const back = () => {
    if (pagesInHistory(window.history.state).length === 0) {
      show(openPageIds(view.layers).slice(0, -1));
      return;
    }
    // A second tap before the browser answers would leave the game
    if (goingBackRef.current) return;
    goingBackRef.current = true;
    window.history.back();
  };

  const dropLeaving = useCallback((id: MenuPageId) => {
    setView((cur) => ({
      ...cur,
      layers: cur.layers.filter((l) => !(l.leaving && l.id === id)),
    }));
  }, []);

  return { layers: view.layers, instant: still || view.instant, open, back, dropLeaving };
}
