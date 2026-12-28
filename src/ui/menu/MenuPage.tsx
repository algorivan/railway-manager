import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowLeft } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { MENU_SLIDE_MS } from './menuPages';

/**
 * Keeps keyboard and screen reader focus on the visible layer: remembers what had focus when the
 * layer gets covered and gives it back when the layer is shown again.
 */
export function useLayerFocus(ref: RefObject<HTMLElement | null>, active: boolean) {
  const lastFocusRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const layer = ref.current;
    if (!active || !layer) return;
    // Scrolling to a layer that is still outside the screen would break the slide
    (lastFocusRef.current ?? layer).focus({ preventScroll: true });
    return () => {
      const focused = document.activeElement;
      lastFocusRef.current =
        focused instanceof HTMLElement && layer.contains(focused) ? focused : null;
    };
  }, [ref, active]);
}

export function MenuPage({
  title,
  step,
  position,
  instant,
  onBack,
  onGone,
  children,
}: {
  title: string;
  step?: string;
  position: 'current' | 'covered' | 'leaving';
  instant: boolean;
  onBack: () => void;
  onGone: () => void;
  /** `settled` turns true once the page has arrived, so heavy content can wait for the slide */
  children: (settled: boolean) => ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [arrived, setArrived] = useState(instant || position === 'covered');
  const [settled, setSettled] = useState(instant);
  const onGoneRef = useRef(onGone);
  onGoneRef.current = onGone;

  useLayoutEffect(() => {
    // Reading the layout fixes the start position, so the browser has something to slide from
    void ref.current?.offsetWidth;
    setArrived(true);
  }, []);

  useLayerFocus(ref, position === 'current');

  useEffect(() => {
    if (position === 'covered') return;
    const timer = window.setTimeout(() => {
      if (position === 'leaving') onGoneRef.current();
      else setSettled(true);
    }, MENU_SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [position]);

  const place = position === 'leaving' || !arrived ? 'is-ahead' : `is-${position}`;

  return (
    <section
      ref={ref}
      className={`mm-page ${place}`}
      tabIndex={-1}
      inert={position !== 'current'}
      aria-label={title}
    >
      <header className="mm-page-head">
        <button
          type="button"
          className="mm-page-back"
          aria-label="Kembali"
          onClick={() => {
            sfx.click();
            onBack();
          }}
        >
          <ArrowLeft size={20} />
        </button>
        <h2>{title}</h2>
        {step && <span className="mm-page-step">{step}</span>}
      </header>
      {children(settled)}
    </section>
  );
}
