import type { AdvisorId } from '../sim/types';
import { assetUrl } from '../utils/assetUrl';

export const ADVISOR_META: Record<
  AdvisorId,
  { name: string; role: string; accent: string; portraitUrl: string }
> = {
  wibowo: {
    name: 'Pak Wibowo',
    role: 'Inspektur Perkeretaapian',
    accent: '#38bdf8',
    portraitUrl: assetUrl('/assets/characters/char-wibowo.png'),
  },
  hendra: {
    name: 'Pak Hendra',
    role: 'Kepala Depo Senior',
    accent: '#f59e0b',
    portraitUrl: assetUrl('/assets/characters/char-hendra.png'),
  },
  rania: {
    name: 'Rania',
    role: 'Analis Komersial',
    accent: '#22c55e',
    portraitUrl: assetUrl('/assets/characters/char-rania.png'),
  },
};

/**
 * Consulting-Case game character portrait rendered from generated high-craft artwork.
 */
export function AdvisorPortrait({ advisor, size = 60 }: { advisor: AdvisorId; size?: number }) {
  const meta = ADVISOR_META[advisor];

  return (
    <div
      style={{
        width: size,
        height: size,
        flex: '0 0 auto',
        borderRadius: 12,
        overflow: 'hidden',
        border: `2px solid ${meta.accent}`,
        background: '#112133',
        boxShadow: `0 4px 12px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.08) inset`,
      }}
    >
      <img
        src={meta.portraitUrl}
        alt={meta.name}
        width={size}
        height={size}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center top',
          display: 'block',
        }}
      />
    </div>
  );
}
