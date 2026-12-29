import { formatRupiahCompact, formatRupiahExact } from './format';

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
  exact = false,
  signed = false,
  total = false,
  plain = false,
  className = '',
}: {
  amount?: number;
  label?: string;
  suffix?: string;
  prefix?: string;
  tone?: PriceTagTone;
  size?: 'xs' | 'sm' | 'md';
  compactMenu?: boolean;
  /** Full number (Rp 1.250.000) instead of the short form (Rp 1,3 jt) */
  exact?: boolean;
  /** Puts a + in front of income */
  signed?: boolean;
  /** An income, cost total or balance: 0 reads "Rp 0" instead of "Gratis" */
  total?: boolean;
  /** No capsule, for large totals that already sit in their own card */
  plain?: boolean;
  className?: string;
}) {
  const isFree = amount === 0 && !label && !total;
  const effectiveTone: PriceTagTone = isFree ? 'free' : tone;
  const formatted =
    label ??
    (amount === undefined
      ? ''
      : isFree
        ? 'Gratis'
        : compactMenu
          ? formatMenuRupiah(amount)
          : `${signed && amount > 0 ? '+' : ''}${exact ? formatRupiahExact(amount) : formatRupiahCompact(amount)}`);

  return (
    <span
      className={`ui-price-tag tone-${effectiveTone} size-${size}${plain ? ' is-plain' : ''}${className ? ` ${className}` : ''}`}
    >
      {prefix && <span className="ui-price-tag-prefix">{prefix}</span>}
      <strong className="ui-price-tag-value mono">{formatted}</strong>
      {suffix && <span className="ui-price-tag-suffix">{suffix}</span>}
    </span>
  );
}
