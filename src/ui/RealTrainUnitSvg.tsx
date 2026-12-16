import type { CustomLivery, LiveryStyle } from '../sim/types';
import { assetUrl } from '../utils/assetUrl';
import { ROLLING_STOCK_V2_MANIFEST } from './rollingStockManifest';

export type TrainSpriteView = 'consist' | 'preview' | 'side-left' | 'side-right' | 'side-card';

interface RealTrainUnitSvgProps {
  kind: 'loco' | 'coach' | 'wagon' | 'special';
  specId: string;
  livery: LiveryStyle;
  customLivery?: CustomLivery | null;
  trainmark?: string;
  accentColor?: string;
  onClick?: () => void;
  title?: string;
  /** Compact thumbnail mode for catalog cards & side inspector */
  compact?: boolean;
  /** Hide floating top badge when card already prints the code */
  hideBadge?: boolean;
  /**
   * Explicit sprite projection:
   * - 'preview': 3/4 Blender Cycles perspective WebP (default when compact=true)
   * - 'side-card': orthographic side-right WebP scaled to fill card placeholder boxes cleanly
   * - 'consist': uniform 40 px/m orthographic side-right WebP with coupler trimming (default when compact=false)
   * - 'side-left' / 'side-right': explicit orthographic elevation WebP
   */
  view?: TrainSpriteView;
}

const BADGE_LABELS: Record<string, { label: string; bg: string }> = {
  CC201: { label: 'CC201', bg: '#bc2926' },
  CC203: { label: 'CC203', bg: '#2f4558' },
  CC206: { label: 'CC206', bg: '#e87824' },
  CC205: { label: 'CC205', bg: '#b45309' },
  BB303: { label: 'BB303', bg: '#d97706' },
  BB304: { label: 'BB304', bg: '#1e5b3a' },
  K3_STD: { label: 'K3 106', bg: '#f1842b' },
  K3_PREM17: { label: 'K3 P17', bg: '#80222e' },
  K3_PREM: { label: 'K3 SS18', bg: '#842632' },
  K3_NG_V1: { label: 'K3 NG V1', bg: '#ea580c' },
  K3_NEWGEN: { label: 'K3 SSNG', bg: '#f47d25' },
  K1_GEN1: { label: 'K1 LEBAR', bg: '#2e6ea6' },
  K1_GEN2: { label: 'K1 PSWT', bg: '#2e6ea6' },
  K1_NEWIMG: { label: 'K1 NI16', bg: '#2563eb' },
  K1_SS18: { label: 'K1 SS18', bg: '#475569' },
  K1_EXEC: { label: 'K1 SSNG', bg: '#3199c5' },
  K1_LUXURY: { label: 'LUX 22', bg: '#c6a35d' },
  M1_DINING: { label: 'M1', bg: '#e77a29' },
  M1_SSNG: { label: 'M1 SSNG', bg: '#d97706' },
  MP_DINING_POWER: { label: 'MP3', bg: '#ef7924' },
  P_POWER: { label: 'P', bg: '#6f7b84' },
  P_SSNG: { label: 'P SSNG', bg: '#475569' },
  NR_RESCUE: { label: 'NR', bg: '#eab308' },
  KRD_PENOLONG: { label: 'KRD NR', bg: '#ca8a04' },
  MTT_TAMPER: { label: 'MTT', bg: '#d97706' },
  PBR_BALLAST: { label: 'PBR', bg: '#b45309' },
  KRL_T8500_TC: { label: '8500 TC', bg: '#b91c1c' },
  KRL_T8500_M: { label: '8500 M', bg: '#ca8a04' },
  KRL_203_TC: { label: '203 TC', bg: '#b91c1c' },
  KRL_203_M: { label: '203 M', bg: '#991b1b' },
  KRL_205_TC: { label: '205 TC', bg: '#c82333' },
  KRL_205_M: { label: '205 M', bg: '#b91c1c' },
  KRL_TM6000_TC: { label: '6000 TC', bg: '#be123c' },
  KRL_TM6000_M: { label: '6000 M', bg: '#9f1239' },
  KRL_TM7000_TC: { label: '7000 TC', bg: '#dc2626' },
  KRL_TM7000_M: { label: '7000 M', bg: '#eab308' },
  KRL_I9000_TC: { label: 'i9000 TC', bg: '#d21f2b' },
  KRL_I9000_M: { label: 'i9000 M', bg: '#475569' },
  KRL_EA203_TC: { label: 'EA203 TC', bg: '#f37021' },
  KRL_EA203_M: { label: 'EA203 M', bg: '#1565c0' },
  KRL_CLI_TC: { label: 'CLI-125 TC', bg: '#d9381e' },
  KRL_CLI_M: { label: 'CLI-125 M', bg: '#262d36' },
  KRL_CLI225_TC: { label: 'CLI-225 TC', bg: '#e11d48' },
  KRL_CLI225_M: { label: 'CLI-225 M', bg: '#1e293b' },
  GD_FLAT: { label: 'GD 50', bg: '#1d4ed8' },
  GB_BOX: { label: 'GB 42', bg: '#ea580c' },
  KKW_TANK: { label: 'KKW 45', bg: '#dc2626' },
  KKBW_OPEN: { label: 'KKBW 50', bg: '#334155' },
};

/**
 * Renders V2 Blender Cycles rolling stock sprites derived directly from the 3D master models:
 * - Shop / catalog / inspector cards use 3/4 perspective WebP previews (`view="preview"`).
 * - Consist builders & live train carousels use uniform 40 px/m orthographic side WebP sprites
 *   (`view="consist"`) with identical railhead baselines and programmatic coupler trimming so
 *   locomotive vs. coach lengths remain physically accurate and coupled units join seamlessly.
 */
export function RealTrainUnitSvg({
  kind,
  specId,
  trainmark,
  onClick,
  title,
  compact = false,
  hideBadge = false,
  view,
}: RealTrainUnitSvgProps) {
  const resolvedView: TrainSpriteView = view ?? (compact ? 'preview' : 'consist');
  const fallbackId = kind === 'loco' ? 'CC201' : 'K1_EXEC';
  const entry = ROLLING_STOCK_V2_MANIFEST[specId] ?? ROLLING_STOCK_V2_MANIFEST[fallbackId];

  const rawSrc =
    resolvedView === 'preview'
      ? entry.sprites.preview
      : resolvedView === 'side-left'
        ? entry.sprites.left
        : entry.sprites.right;
  const src = assetUrl(rawSrc);

  const badge = BADGE_LABELS[specId] ?? { label: specId, bg: '#334155' };

  // Preserve authentic Blender PBR studio colors with neutral contact shadow only (no monochrome/desaturate filter)
  const filter =
    resolvedView === 'preview' || resolvedView === 'side-card'
      ? 'drop-shadow(0 2px 3px rgba(15,23,42,0.22))'
      : 'drop-shadow(0 2px 4px rgba(15,23,42,0.34))';
  const effectiveTitle = trainmark ? `${title ?? specId} · ${trainmark}` : (title ?? specId);

  // Full-box orthographic side-view card mode for Fleet / Catalog / Depot / Drawer placeholders
  if (resolvedView === 'side-card') {
    return (
      <div
        onClick={onClick}
        title={effectiveTitle}
        data-asset-version="2"
        data-view="side-card"
        data-length-m={entry.dimensions.lengthMeters}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          maxWidth: '100%',
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: onClick ? 'pointer' : 'default',
          overflow: 'hidden',
        }}
      >
        <img
          src={src}
          alt={effectiveTitle}
          loading="lazy"
          decoding="async"
          style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            objectPosition: 'center center',
            display: 'block',
            filter,
            pointerEvents: 'none',
          }}
        />
      </div>
    );
  }

  // Uniform CSS height for orthographic consist views guarantees identical pixels-per-meter
  // and exact railhead baseline alignment across locomotives (13.4-15.8m) and coaches (20.0m).
  const isOrthoConsist = resolvedView !== 'preview';
  const sideMeta =
    resolvedView === 'side-left' ? entry.spriteMetadata.left : entry.spriteMetadata.right;

  if (isOrthoConsist) {
    const imgHeight = compact ? 36 : 44;
    const scale = imgHeight / sideMeta.heightPx;
    const naturalWidth = Math.round(sideMeta.widthPx * scale);
    const leftGapPx =
      resolvedView === 'side-left'
        ? sideMeta.frontCouplerPx * scale
        : sideMeta.rearCouplerPx * scale;
    const rightGapPx =
      resolvedView === 'side-left'
        ? (sideMeta.widthPx - sideMeta.rearCouplerPx) * scale
        : (sideMeta.widthPx - sideMeta.frontCouplerPx) * scale;
    // Trim transparent margin outside coupler tips so adjacent coupled vehicles lock cleanly
    const trimLeft = Math.max(0, Number((leftGapPx - 0.5).toFixed(1)));
    const trimRight = Math.max(0, Number((rightGapPx - 0.5).toFixed(1)));

    return (
      <div
        onClick={onClick}
        title={effectiveTitle}
        data-asset-version="2"
        data-view={resolvedView}
        data-length-m={entry.dimensions.lengthMeters}
        data-ppm={sideMeta.pixelsPerMeter}
        style={{
          position: 'relative',
          flex: '0 0 auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          cursor: onClick ? 'pointer' : 'default',
          marginLeft: -trimLeft,
          marginRight: -trimRight,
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
          alt={effectiveTitle}
          width={naturalWidth}
          height={imgHeight}
          loading="lazy"
          decoding="async"
          style={{
            height: imgHeight,
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
            filter,
            pointerEvents: 'none',
          }}
        />
      </div>
    );
  }

  // 3/4 Perspective catalog & inspector preview card
  const previewMaxHeight = compact ? 44 : 64;

  return (
    <div
      onClick={onClick}
      title={effectiveTitle}
      data-asset-version="2"
      data-view="preview"
      data-length-m={entry.dimensions.lengthMeters}
      style={{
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
      }}
    >
      {!hideBadge && (
        <span
          className="mono"
          style={{
            fontSize: 7.5,
            fontWeight: 800,
            color: '#fff',
            background: badge.bg,
            padding: '0px 4px',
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
        loading="lazy"
        decoding="async"
        style={{
          width: '100%',
          height: '100%',
          maxWidth: '100%',
          maxHeight: previewMaxHeight,
          objectFit: 'contain',
          objectPosition: 'center',
          display: 'block',
          filter,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
