import { CheckCircle2, Circle } from 'lucide-react';
import type { GovMouConditionItem } from '../sim/govMou';

/** Daftar periksa: apa yang masih kurang sebelum instansi mengirim surat MoU */
export function GovMouConditions({ items }: { items: GovMouConditionItem[] }) {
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
