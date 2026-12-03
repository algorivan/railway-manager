import type { LiveryStyle } from '../sim/types';

interface RealTrainUnitSvgProps {
  kind: 'loco' | 'coach';
  specId: string;
  livery: LiveryStyle;
  accentColor?: string;
  onClick?: () => void;
  title?: string;
  /** Compact thumbnail mode for catalog cards & side inspector */
  compact?: boolean;
  /** Hide floating top badge when card already prints the code */
  hideBadge?: boolean;
}

const BADGE_LABELS: Record<string, { label: string; bg: string }> = {
  CC201: { label: 'CC201', bg: '#0284c7' },
  CC203: { label: 'CC203', bg: '#0ea5e9' },
  CC206: { label: 'CC206', bg: '#f97316' },
  K3_STD: { label: 'K3', bg: '#f97316' },
  K3_NEWGEN: { label: 'K3 NG', bg: '#ea580c' },
  K1_EXEC: { label: 'K1', bg: '#0284c7' },
  K1_LUXURY: { label: 'LUX', bg: '#d97706' },
  M1_DINING: { label: 'M1', bg: '#dc2626' },
  P_POWER: { label: 'PWR', bg: '#475569' },
};

/**
 * Displays realistic image-generated side-elevation modern Indonesian railway livery sprites
 * inside the Depot Consist Builder, Catalog cards, and Train Side Drawer.
 */
export function RealTrainUnitSvg({
  kind,
  specId,
  livery,
  onClick,
  title,
  compact = false,
  hideBadge = false,
}: RealTrainUnitSvgProps) {
  const src =
    kind === 'loco'
      ? specId === 'CC206'
        ? '/assets/trains/loco-cc206-side.png'
        : '/assets/trains/loco-cc201-side.png'
      : '/assets/trains/coach-modern-side.png';

  const badge = BADGE_LABELS[specId] ?? { label: specId, bg: '#334155' };

  // Subtle livery/class tone variation while preserving crisp modern Indonesian livery
  let filter = compact
    ? 'drop-shadow(0 2px 2px rgba(20,22,25,0.35))'
    : 'drop-shadow(0 3px 4px rgba(0,0,0,0.65))';
  if (livery === 'vintage') {
    filter += ' sepia(0.28) saturate(1.15)';
  } else if (livery === 'stainless') {
    filter += ' saturate(0.88) brightness(1.04) contrast(1.06)';
  }
  if (specId === 'P_POWER') {
    filter += ' brightness(0.8) saturate(0.45)';
  } else if (specId === 'M1_DINING') {
    filter += ' saturate(1.22) hue-rotate(-8deg)';
  } else if (specId === 'K1_LUXURY') {
    filter += ' saturate(1.2) brightness(1.05) sepia(0.14)';
  } else if (specId === 'K1_EXEC') {
    filter += ' contrast(1.06) brightness(1.03)';
  } else if (specId === 'CC203') {
    filter += ' brightness(1.06) contrast(1.05)';
  }

  const imgHeight = compact ? (kind === 'loco' ? 28 : 25) : kind === 'loco' ? 38 : 34;

  return (
    <div
      onClick={onClick}
      title={title ?? specId}
      style={{
        position: 'relative',
        flex: '0 0 auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        cursor: onClick ? 'pointer' : 'default',
        marginRight: compact ? 0 : -2,
      }}
    >
      {!hideBadge && (
        <span
          className="mono"
          style={{
            fontSize: compact ? 7.5 : 8.5,
            fontWeight: 800,
            color: '#fff',
            background: badge.bg,
            padding: compact ? '0px 4px' : '1px 5px',
            borderRadius: 2,
            marginBottom: 2,
            letterSpacing: 0.3,
          }}
        >
          {badge.label}
        </span>
      )}
      <img
        src={src}
        alt={title ?? specId}
        style={{
          height: imgHeight,
          width: 'auto',
          maxWidth: '100%',
          objectFit: 'contain',
          display: 'block',
          filter,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
