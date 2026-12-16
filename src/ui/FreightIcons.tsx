import type { FreightCommodityId } from '../sim/types';

interface IconProps {
  size?: number;
  className?: string;
}

/** Crisp inline SVG icons for the 6 Nusantara Freight Commodities + freight badges */
export function FreightCommodityIcon({
  commodityId,
  size = 16,
  className,
}: {
  commodityId: FreightCommodityId;
  size?: number;
  className?: string;
}) {
  switch (commodityId) {
    case 'container':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2" y="6" width="20" height="12" rx="1.5" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="1.4" />
          <path d="M6 6v12M10 6v12M14 6v12M18 6v12" stroke="#93c5fd" strokeWidth="1.2" opacity="0.85" />
          <rect x="2" y="16.5" width="20" height="2" rx="0.5" fill="#f59e0b" />
        </svg>
      );
    case 'parcel':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3 8.5L12 4l9 4.5v7L12 20l-9-4.5v-7z" fill="#ea580c" stroke="#9a3412" strokeWidth="1.4" />
          <path d="M12 4v16M3 8.5l9 4.5 9-4.5" stroke="#ffedd5" strokeWidth="1.3" />
          <path d="M7.5 6.25l9 4.5" stroke="#fde68a" strokeWidth="1.4" />
        </svg>
      );
    case 'cement_bag':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" fill="#64748b" stroke="#334155" strokeWidth="1.4" />
          <rect x="6.5" y="9" width="11" height="6" rx="1" fill="#e2e8f0" />
          <path d="M8.5 12h7" stroke="#334155" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'fuel_bbm':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="7" width="19" height="10" rx="5" fill="#f1f5f9" stroke="#dc2626" strokeWidth="1.6" />
          <rect x="6" y="10.5" width="12" height="3" rx="1" fill="#dc2626" />
          <rect x="9.5" y="4.5" width="5" height="2.5" rx="0.8" fill="#475569" />
        </svg>
      );
    case 'coal':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 11l3-4 4 1.5L15 6l5 5v6H4v-6z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.4" />
          <rect x="3" y="13" width="18" height="5.5" rx="1" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
          <path d="M7 13v5.5M12 13v5.5M17 13v5.5" stroke="#94a3b8" strokeWidth="1.1" />
        </svg>
      );
    case 'steel':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9" cy="14" r="5" fill="#475569" stroke="#1e293b" strokeWidth="1.4" />
          <circle cx="9" cy="14" r="2" fill="#cbd5e1" />
          <circle cx="15.5" cy="10.5" r="4.5" fill="#64748b" stroke="#1e293b" strokeWidth="1.4" />
          <circle cx="15.5" cy="10.5" r="1.7" fill="#e2e8f0" />
        </svg>
      );
  }
}

export function DoubleTractionIcon({ size = 14, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="7" width="8.5" height="9" rx="1.5" fill="#d97706" stroke="#92400e" strokeWidth="1.4" />
      <rect x="13.5" y="7" width="8.5" height="9" rx="1.5" fill="#d97706" stroke="#92400e" strokeWidth="1.4" />
      <path d="M10.5 12h3" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="4.8" cy="17.5" r="1.4" fill="#334155" />
      <circle cx="8" cy="17.5" r="1.4" fill="#334155" />
      <circle cx="16" cy="17.5" r="1.4" fill="#334155" />
      <circle cx="19.2" cy="17.5" r="1.4" fill="#334155" />
    </svg>
  );
}

export function FreightTerminalIcon({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 20V6h16v14" stroke="#d97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2 6h20" stroke="#1d4ed8" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 6v5" stroke="#64748b" strokeWidth="1.5" />
      <rect x="8.5" y="11" width="7" height="5" rx="0.8" fill="#1d4ed8" />
      <path d="M2 20h20" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
