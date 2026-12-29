import { Check, Circle } from 'lucide-react';
import type { ReactNode } from 'react';

/** Short facts side by side as separate chips, so no "A / B / C" text is needed. */
export function DataChips({ items }: { items: ReactNode[] }) {
  return (
    <span className="data-chips">
      {items.map((item, i) =>
        item === null || item === undefined || item === false || item === '' ? null : (
          <span key={i} className="data-chip mono">
            {item}
          </span>
        )
      )}
    </span>
  );
}

/** Check or empty circle in front of a requirement */
export function StatusMark({ ok, size = 11 }: { ok: boolean; size?: number }) {
  const Icon = ok ? Check : Circle;
  return <Icon className="status-mark" size={size} strokeWidth={ok ? 3 : 2.2} aria-label={ok ? 'Terpenuhi' : 'Belum'} />;
}
