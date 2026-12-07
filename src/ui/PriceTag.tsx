import { Tag } from 'lucide-react';
import { formatRupiahCompact } from './format';

export type PriceTagTone = 'price' | 'cost' | 'profit' | 'fee' | 'free';

export function formatMenuRupiah(rp: number): string {
  if (rp === 0) return 'Gratis';
  if (rp >= 1_000_000) return formatRupiahCompact(rp);
  const k = rp / 1_000;
  return `Rp ${Number.isInteger(k) ? k : k.toFixed(1).replace('.', ',')} rb`;
}

export function PriceTag({
  amount,
  label,
  suffix,
  prefix,
  tone = 'price',
  size = 'sm',
  compactMenu = false,
  className = '',
}: {
  amount?: number;
  label?: string;
  suffix?: string;
  prefix?: string;
  tone?: PriceTagTone;
  size?: 'xs' | 'sm' | 'md';
  compactMenu?: boolean;
  className?: string;
}) {
  const isFree = amount === 0 && !label;
  const effectiveTone: PriceTagTone = isFree ? 'free' : tone;
  const formatted =
    label ??
    (amount === undefined
      ? ''
      : compactMenu
        ? formatMenuRupiah(amount)
        : amount === 0
          ? 'Gratis'
          : formatRupiahCompact(amount));

  return (
    <span
      className={`ui-price-tag tone-${effectiveTone} size-${size}${className ? ` ${className}` : ''}`}
    >
      <Tag className="ui-price-tag-icon" size={size === 'xs' ? 9 : size === 'md' ? 12 : 10} aria-hidden="true" />
      {prefix && <span className="ui-price-tag-prefix">{prefix}</span>}
      <strong className="ui-price-tag-value mono">{formatted}</strong>
      {suffix && <span className="ui-price-tag-suffix">{suffix}</span>}
    </span>
  );
}
