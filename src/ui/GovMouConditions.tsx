import { CheckCircle2, Circle } from 'lucide-react';

/** Daftar periksa syarat kontrak: yang sudah dan yang belum terpenuhi */
export function GovMouConditions({ items }: { items: ReadonlyArray<{ id: string; label: string; met: boolean }> }) {
  return (
    <ul className="mou-condition-list">
      {items.map((item) => (
        <li key={item.id} className={item.met ? 'is-met' : ''}>
          {item.met ? <CheckCircle2 size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
          <span>
            {item.label}
            <span className="mou-sr-only">{item.met ? ' (terpenuhi)' : ' (belum terpenuhi)'}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
