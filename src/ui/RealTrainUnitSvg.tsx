import type { LiveryStyle } from '../sim/types';
import { assetUrl } from '../utils/assetUrl';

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
  CC201: { label: 'CC201', bg: '#b91c1c' },
  CC203: { label: 'CC203', bg: '#0284c7' },
  CC206: { label: 'CC206', bg: '#ea580c' },
  BB304: { label: 'BB304', bg: '#0d9488' },
  K3_STD: { label: 'K3 106', bg: '#ea580c' },
  K3_PREM: { label: 'K3 80', bg: '#475569' },
  K3_NEWGEN: { label: 'K3 NG', bg: '#9b1c63' },
  K1_GEN1: { label: 'K1 G1', bg: '#1d4ed8' },
  K1_GEN2: { label: 'K1 G2', bg: '#334155' },
  K1_EXEC: { label: 'K1 NG', bg: '#2563eb' },
  K1_LUXURY: { label: 'LUX 22', bg: '#b45309' },
  M1_DINING: { label: 'M1', bg: '#c2410c' },
  MP_DINING_POWER: { label: 'MP1', bg: '#d97706' },
  P_POWER: { label: 'PWR', bg: '#334155' },
};

const LOCO_SPRITE_MAP: Record<string, string> = {
  CC201: '/assets/trains/loco-cc201-side.png',
  CC203: '/assets/trains/loco-cc203-side.png',
  CC206: '/assets/trains/loco-cc206-side.png',
  BB304: '/assets/trains/loco-bb304-side.png',
};

const COACH_SPRITE_MAP: Record<string, string> = {
  K3_STD: '/assets/trains/coach-k3-std-side.png',
  K3_PREM: '/assets/trains/coach-k3-prem-side.png',
  K3_NEWGEN: '/assets/trains/coach-k3-newgen-side.png',
  K1_GEN1: '/assets/trains/coach-k1-gen1-side.png',
  K1_GEN2: '/assets/trains/coach-k1-gen2-side.png',
  K1_EXEC: '/assets/trains/coach-k1-exec-side.png',
  K1_LUXURY: '/assets/trains/coach-k1-luxury-side.png',
  M1_DINING: '/assets/trains/coach-m1-dining-side.png',
  MP_DINING_POWER: '/assets/trains/coach-mp-hybrid-side.png',
  P_POWER: '/assets/trains/coach-p-power-side.png',
};

/**
 * Displays image-generated studio side-elevation Indonesian railway livery sprites
 * with distinct metallic steel finishes & color motifs for every carriage variant.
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
  const rawSrc =
    kind === 'loco'
      ? LOCO_SPRITE_MAP[specId] ?? '/assets/trains/loco-cc201-side.png'
      : COACH_SPRITE_MAP[specId] ?? '/assets/trains/coach-k1-exec-side.png';
  const src = assetUrl(rawSrc);

  const badge = BADGE_LABELS[specId] ?? { label: specId, bg: '#334155' };

  // Livery metallic finish grading while preserving each unit's authentic Blender PBR studio sprite
  let filter = compact
    ? 'drop-shadow(0 2px 3px rgba(15,23,42,0.32))'
    : 'drop-shadow(0 3px 5px rgba(15,23,42,0.52))';
  if (livery === 'vintage') {
    filter += ' sepia(0.24) saturate(1.12) contrast(1.03)';
  } else if (livery === 'stainless') {
    filter += ' saturate(0.92) brightness(1.04) contrast(1.08)';
  } else {
    filter += ' contrast(1.02) saturate(1.03)';
  }

  const imgHeight = compact ? (kind === 'loco' ? 36 : 34) : kind === 'loco' ? 40 : 36;

  return (
    <div
      onClick={onClick}
      title={title ?? specId}
      style={
        compact
          ? {
              position: 'relative',
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: onClick ? 'pointer' : 'default',
            }
          : {
              position: 'relative',
              flex: '0 0 auto',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'flex-end',
              cursor: onClick ? 'pointer' : 'default',
              marginRight: -1,
            }
      }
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
            borderRadius: 4,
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
        style={
          compact
            ? {
                width: '100%',
                height: '100%',
                maxWidth: '100%',
                maxHeight: imgHeight,
                objectFit: 'contain',
                objectPosition: 'center',
                display: 'block',
                filter,
                pointerEvents: 'none',
              }
            : {
                height: imgHeight,
                width: 'auto',
                objectFit: 'contain',
                display: 'block',
                filter,
                pointerEvents: 'none',
              }
        }
      />
    </div>
  );
}
