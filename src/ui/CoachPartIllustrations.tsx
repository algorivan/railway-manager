import type {
  BogieTypeId,
  CarriageFacilityId,
  CustomLivery,
  LiveryPattern,
  LiveryStyle,
  SeatLayoutId,
} from '../sim/types';
import {
  DEFAULT_LIVERY_PRESETS,
  SEAT_LAYOUT_CATALOG,
} from '../sim/carriageCustomization';

/**
 * Technical side-elevation SVG illustrations for Indonesian railway bogies (K5, K8, K9, K10).
 */
export function BogieIllustrationSvg({
  bogieId,
  width = 112,
  height = 54,
}: {
  bogieId: BogieTypeId;
  width?: number;
  height?: number;
}) {
  const isAirSpring = bogieId === 'bogie_k10';
  const isBolsterless = bogieId === 'bogie_k9' || bogieId === 'bogie_k10';
  const accent =
    bogieId === 'bogie_k10'
      ? '#0064ad'
      : bogieId === 'bogie_k9'
        ? '#0f766e'
        : bogieId === 'bogie_k8'
          ? '#f37021'
          : '#64748b';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 120 56"
      role="img"
      aria-label={`Ilustrasi ${bogieId}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* Rail track line */}
      <rect x="4" y="48" width="112" height="3" rx="1" fill="#475569" />
      <rect x="4" y="51" width="112" height="2" fill="#94a3b8" opacity="0.45" />

      {/* Left & Right Wheelsets */}
      {[28, 92].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="36" r="12" fill="#334155" stroke="#1e293b" strokeWidth="2" />
          <circle cx={cx} cy="36" r="8.5" fill="#64748b" />
          <circle cx={cx} cy="36" r="4" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
          <circle cx={cx} cy="36" r="1.6" fill="#0f172a" />
        </g>
      ))}

      {/* Main Bogie Side Frame */}
      {isBolsterless ? (
        <path
          d="M14 26 L26 22 L94 22 L106 26 L106 32 L92 32 L82 28 L38 28 L28 32 L14 32 Z"
          fill="#1e293b"
          stroke={accent}
          strokeWidth="1.2"
        />
      ) : (
        <path
          d="M14 25 L106 25 L106 32 L90 32 L84 36 L36 36 L30 32 L14 32 Z"
          fill="#334155"
          stroke="#1e293b"
          strokeWidth="1.2"
        />
      )}

      {/* Primary axlebox springs */}
      {[28, 92].map((cx) => (
        <g key={`sp_${cx}`}>
          <rect x={cx - 4} y="20" width="8" height="6" rx="1.2" fill="#475569" />
          <line x1={cx - 3} y1="22" x2={cx + 3} y2="22" stroke="#cbd5e1" strokeWidth="1" />
          <line x1={cx - 3} y1="24.2" x2={cx + 3} y2="24.2" stroke="#cbd5e1" strokeWidth="1" />
        </g>
      ))}

      {/* Secondary Suspension — distinct per bogie generation */}
      {bogieId === 'bogie_k5' && (
        <g>
          {/* Classic K5 elliptical leaf spring */}
          <path d="M44 33 Q60 25 76 33" fill="none" stroke="#94a3b8" strokeWidth="2.4" />
          <path d="M46 35 Q60 29 74 35" fill="none" stroke="#cbd5e1" strokeWidth="1.8" />
          <rect x="55" y="21" width="10" height="7" rx="1" fill="#475569" />
        </g>
      )}

      {bogieId === 'bogie_k8' && (
        <g>
          {/* K8 heavy dual coil springs */}
          {[51, 63].map((x) => (
            <g key={x}>
              <rect x={x} y="18" width="6" height="15" rx="1.5" fill="#f37021" opacity="0.22" />
              <path
                d={`M${x} 20 L${x + 6} 22.5 L${x} 25 L${x + 6} 27.5 L${x} 30 L${x + 6} 32`}
                fill="none"
                stroke="#f37021"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      )}

      {bogieId === 'bogie_k9' && (
        <g>
          {/* K9 bolsterless coil + hydraulic vertical damper */}
          <rect x="46" y="18" width="9" height="14" rx="2" fill="#0f766e" opacity="0.24" />
          <path d="M47 20 L54 22.5 L47 25 L54 27.5 L47 30" fill="none" stroke="#0f766e" strokeWidth="1.8" />
          <rect x="65" y="18" width="9" height="14" rx="2" fill="#0f766e" opacity="0.24" />
          <path d="M66 20 L73 22.5 L66 25 L73 27.5 L66 30" fill="none" stroke="#0f766e" strokeWidth="1.8" />
          {/* Hydraulic damper */}
          <rect x="58" y="17" width="4" height="16" rx="1" fill="#14b8a6" />
          <line x1="60" y1="14" x2="60" y2="33" stroke="#0f172a" strokeWidth="1.2" />
        </g>
      )}

      {isAirSpring && (
        <g>
          {/* K10 Pneumatic Air-Spring Bellows + Yaw Damper */}
          <rect x="44" y="15" width="32" height="4" rx="1.5" fill="#0064ad" />
          <ellipse cx="52" cy="23" rx="7" ry="4.5" fill="#0284c7" stroke="#0f172a" strokeWidth="1.2" />
          <ellipse cx="68" cy="23" rx="7" ry="4.5" fill="#0284c7" stroke="#0f172a" strokeWidth="1.2" />
          <line x1="45" y1="23" x2="59" y2="23" stroke="#bae6fd" strokeWidth="1.1" />
          <line x1="61" y1="23" x2="75" y2="23" stroke="#bae6fd" strokeWidth="1.1" />
          {/* Horizontal yaw damper */}
          <rect x="42" y="29" width="36" height="3.2" rx="1.5" fill="#f37021" />
        </g>
      )}

      {/* Code tag */}
      <rect x="4" y="4" width="24" height="12" rx="3" fill={accent} />
      <text x="16" y="12.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#ffffff" fontFamily="monospace">
        {bogieId.replace('bogie_', '').toUpperCase()}
      </text>
    </svg>
  );
}

/**
 * Top-down carriage interior floorplan SVG illustrating exact seat configuration (3-2, 2-2, 2-1, 1-1)
 * and passenger density (106, 80, 72, 52, 50, 46, 26, 22, 16 seats).
 */
export function SeatFloorplanSvg({
  seatLayoutId,
  width = 136,
  height = 56,
}: {
  seatLayoutId: SeatLayoutId;
  width?: number;
  height?: number;
}) {
  const spec = SEAT_LAYOUT_CATALOG[seatLayoutId];
  const displayRows = Math.min(10, Math.max(5, Math.round(spec.rows / 2)));
  const isLuxury = spec.role === 'luxury';
  const isExec = spec.role === 'executive';
  const seatFill = isLuxury ? '#b45309' : isExec ? '#0064ad' : '#f37021';
  const seatSoft = isLuxury ? '#fef3c7' : isExec ? '#dbeafe' : '#ffedd5';

  const padX = 12;
  const usableW = 116;
  const stepX = usableW / displayRows;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 140 58"
      role="img"
      aria-label={`Denah kursi ${spec.name}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* Coach body shell */}
      <rect x="3" y="4" width="134" height="50" rx="7" fill="#f8fafc" stroke="#64748b" strokeWidth="1.6" />
      {/* Vestibule doors left & right */}
      <rect x="5" y="12" width="5" height="34" rx="1.5" fill="#e2e8f0" />
      <rect x="130" y="12" width="5" height="34" rx="1.5" fill="#e2e8f0" />
      {/* Center aisle */}
      <rect x="11" y="25" width="118" height="8" rx="1" fill="#e2e8f0" opacity="0.6" />

      {/* Seat rows */}
      {Array.from({ length: displayRows }).map((_, rIdx) => {
        const x = padX + rIdx * stepX + 1.5;
        const w = Math.max(5.5, stepX - 3.2);
        const isFacingBack = spec.facingPairs && rIdx % 2 === 1;

        return (
          <g key={rIdx}>
            {/* Top side seats (leftCols) */}
            {Array.from({ length: spec.leftCols }).map((__, cIdx) => {
              const h = spec.leftCols === 3 ? 5.2 : spec.leftCols === 2 ? 7.8 : 13.5;
              const y = 7 + cIdx * (h + 1.1);
              return (
                <g key={`t_${cIdx}`}>
                  <rect x={x} y={y} width={w} height={h} rx="1.4" fill={seatSoft} stroke={seatFill} strokeWidth="0.9" />
                  <rect
                    x={isFacingBack ? x + w - 1.8 : x}
                    y={y + 0.6}
                    width="1.8"
                    height={Math.max(2, h - 1.2)}
                    rx="0.6"
                    fill={seatFill}
                  />
                </g>
              );
            })}

            {/* Bottom side seats (rightCols) */}
            {Array.from({ length: spec.rightCols }).map((__, cIdx) => {
              const h = spec.rightCols === 2 ? 7.8 : 13.5;
              const totalH = spec.rightCols * h + (spec.rightCols - 1) * 1.1;
              const y = 51 - totalH + cIdx * (h + 1.1);
              return (
                <g key={`b_${cIdx}`}>
                  <rect x={x} y={y} width={w} height={h} rx="1.4" fill={seatSoft} stroke={seatFill} strokeWidth="0.9" />
                  <rect
                    x={isFacingBack ? x + w - 1.8 : x}
                    y={y + 0.6}
                    width="1.8"
                    height={Math.max(2, h - 1.2)}
                    rx="0.6"
                    fill={seatFill}
                  />
                </g>
              );
            })}

            {/* Suite partition walls for 16-seat private compartment */}
            {seatLayoutId === 'seat_lx_16' && rIdx > 0 && (
              <line x1={x - 1.4} y1="6" x2={x - 1.4} y2="24" stroke="#94a3b8" strokeWidth="1" />
            )}
            {seatLayoutId === 'seat_lx_16' && rIdx > 0 && (
              <line x1={x - 1.4} y1="34" x2={x - 1.4} y2="52" stroke="#94a3b8" strokeWidth="1" />
            )}
          </g>
        );
      })}

      {/* Seat count pill in aisle center */}
      <rect x="47" y="22.5" width="46" height="13" rx="4" fill="#0f172a" opacity="0.86" />
      <text x="70" y="31.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#ffffff" fontFamily="monospace">
        {spec.seats} · {spec.arrangement}
      </text>
    </svg>
  );
}

/**
 * Technical schematic SVG illustrations for onboard coach facilities.
 */
export function FacilityIllustrationSvg({
  facilityId,
  size = 44,
}: {
  facilityId: CarriageFacilityId;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={`Ilustrasi fasilitas ${facilityId}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <rect x="2" y="2" width="44" height="44" rx="9" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.5" />

      {facilityId === 'fac_power_socket' && (
        <g>
          {/* Wall power outlet 220V + USB */}
          <rect x="10" y="10" width="28" height="28" rx="4" fill="#ffffff" stroke="#475569" strokeWidth="1.6" />
          <circle cx="20" cy="24" r="6.5" fill="#e2e8f0" stroke="#334155" strokeWidth="1.2" />
          <circle cx="17.8" cy="24" r="1.4" fill="#0f172a" />
          <circle cx="22.2" cy="24" r="1.4" fill="#0f172a" />
          <rect x="29.5" y="19" width="4.5" height="9.5" rx="1" fill="#0064ad" />
          <rect x="30.8" y="21" width="1.9" height="5.5" fill="#ffffff" />
        </g>
      )}

      {facilityId === 'fac_ac_central' && (
        <g>
          {/* Roof HVAC unit + cool airflow */}
          <rect x="9" y="11" width="30" height="12" rx="3" fill="#0064ad" />
          <line x1="13" y1="15" x2="35" y2="15" stroke="#bae6fd" strokeWidth="1.5" />
          <line x1="13" y1="19" x2="35" y2="19" stroke="#bae6fd" strokeWidth="1.5" />
          <path d="M16 26 Q14 31 16 36" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
          <path d="M24 26 Q22 31 24 36" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
          <path d="M32 26 Q30 31 32 36" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {facilityId === 'fac_overhead_bin' && (
        <g>
          {/* Enclosed aircraft-style overhead bin + suitcase */}
          <path d="M8 14 L40 14 L37 31 L11 31 Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <rect x="17" y="18" width="14" height="10" rx="2" fill="#f37021" stroke="#9a3412" strokeWidth="1.2" />
          <path d="M21 18 L21 15.5 L27 15.5 L27 18" fill="none" stroke="#9a3412" strokeWidth="1.3" />
          <rect x="20" y="33" width="8" height="2.4" rx="1" fill="#475569" />
        </g>
      )}

      {facilityId === 'fac_vacuum_toilet' && (
        <g>
          {/* Stainless vacuum toilet bowl + flush icon */}
          <rect x="14" y="10" width="20" height="8" rx="2" fill="#94a3b8" stroke="#334155" strokeWidth="1.3" />
          <circle cx="30" cy="14" r="1.8" fill="#0064ad" />
          <path d="M15 22 L33 22 L30 33 L18 33 Z" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
          <rect x="18" y="33" width="12" height="5" rx="1.5" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
          <path d="M21 26 Q24 29 27 26" fill="none" stroke="#0284c7" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {facilityId === 'fac_pids' && (
        <g>
          {/* Digital PIDS display board + automatic sliding door indicator */}
          <rect x="8" y="11" width="32" height="13" rx="2.5" fill="#0f172a" stroke="#334155" strokeWidth="1.3" />
          <text x="24" y="20" textAnchor="middle" fontSize="7" fontWeight="800" fill="#f97316" fontFamily="monospace">
            GMR-BD
          </text>
          <rect x="13" y="28" width="10" height="10" rx="1.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          <rect x="25" y="28" width="10" height="10" rx="1.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          <path d="M16 33 L19 33 M29 33 L32 33" stroke="#0064ad" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {facilityId === 'fac_wifi_ife' && (
        <g>
          {/* Seatback IFE screen + Wi-Fi arcs */}
          <rect x="10" y="16" width="28" height="20" rx="3" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          <path d="M18 27 Q24 21 30 27" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M20.5 30 Q24 26.5 27.5 30" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="24" cy="32.5" r="1.4" fill="#f37021" />
          <rect x="16" y="11" width="16" height="3" rx="1.5" fill="#0064ad" />
        </g>
      )}
    </svg>
  );
}

/**
 * Live interactive side-elevation carriage SVG for the Livery Editor & Coach Configurator.
 * Renders body/roof/stripe colors, stripe patterns, stainless sheen, bogie type, operator text & trainmark.
 */
export function LiveryCoachPreviewSvg({
  livery,
  customLivery,
  specId = 'K1_EXEC',
  bogieId = 'bogie_k5',
  trainmark = 'K1 0 26 01 JAKK',
  width = 340,
  height = 104,
}: {
  livery: LiveryStyle;
  customLivery?: CustomLivery | null;
  specId?: string;
  bogieId?: BogieTypeId;
  trainmark?: string;
  width?: number;
  height?: number;
}) {
  const preset = DEFAULT_LIVERY_PRESETS[livery] ?? DEFAULT_LIVERY_PRESETS.plain;
  const bodyColor = customLivery?.bodyColor ?? preset.bodyColor;
  const roofColor = customLivery?.roofColor ?? preset.roofColor;
  const primaryStripe = customLivery?.primaryStripe ?? preset.primaryStripe;
  const accentStripe = customLivery?.accentStripe ?? preset.accentStripe;
  const pattern: LiveryPattern = customLivery?.pattern ?? preset.pattern;
  const isStainless = (customLivery?.finish ?? preset.finish) === 'stainless';
  const operatorText = customLivery?.operatorText ?? (livery === 'plain' ? '' : 'SEPUR INDONESIA');
  const trainmarkColor = customLivery?.trainmarkColor ?? preset.trainmarkColor;

  const isPower = specId === 'P_POWER';
  const isLuxury = specId === 'K1_LUXURY';
  const isGen2Aero = specId === 'K1_GEN2';
  const windowCount = isPower ? 3 : isLuxury ? 6 : isGen2Aero ? 10 : 8;
  const gradId = `ss_sheen_${specId}_${livery}_${customLivery?.id ?? 'def'}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 360 110"
      role="img"
      aria-label={`Pratinjau livery gerbong ${trainmark}`}
      style={{ display: 'block', width: '100%', height: 'auto' }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={isStainless ? 0.42 : 0.14} />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="72%" stopColor="#0f172a" stopOpacity={isStainless ? 0.18 : 0.08} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={isStainless ? 0.25 : 0} />
        </linearGradient>
        <clipPath id={`body_clip_${gradId}`}>
          <rect x="18" y="24" width="324" height="54" rx="5" />
        </clipPath>
      </defs>

      {/* Railbed & Track */}
      <rect x="6" y="96" width="348" height="3.5" rx="1" fill="#475569" />
      <rect x="6" y="100" width="348" height="2" fill="#94a3b8" opacity="0.4" />

      {/* Couplers */}
      <rect x="8" y="70" width="12" height="5" rx="1.5" fill="#1e293b" />
      <rect x="340" y="70" width="12" height="5" rx="1.5" fill="#1e293b" />

      {/* Roof & HVAC pods */}
      <path d="M22 24 Q24 16 34 16 L326 16 Q336 16 338 24 Z" fill={roofColor} />
      <rect x="92" y="12" width="48" height="5" rx="2" fill="#334155" />
      <rect x="220" y="12" width="48" height="5" rx="2" fill="#334155" />

      {/* Main Carbody */}
      <rect x="18" y="24" width="324" height="54" rx="5" fill={bodyColor} stroke="#334155" strokeWidth="1.2" />

      {/* Livery Stripe Patterns clipped cleanly to carbody */}
      <g clipPath={`url(#body_clip_${gradId})`}>
        {pattern === 'classic' && (
          <>
            <rect x="18" y="54" width="324" height="9" fill={primaryStripe} />
            <rect x="18" y="63" width="324" height="3.5" fill={accentStripe} />
          </>
        )}
        {pattern === 'double' && (
          <>
            <rect x="18" y="30" width="324" height="4" fill={primaryStripe} />
            <rect x="18" y="56" width="324" height="8" fill={primaryStripe} />
            <rect x="18" y="64" width="324" height="4" fill={accentStripe} />
          </>
        )}
        {pattern === 'diagonal' && (
          <>
            <rect x="18" y="58" width="324" height="10" fill={primaryStripe} />
            <polygon points="18,78 72,24 94,24 40,78" fill={accentStripe} />
            <polygon points="274,78 328,24 342,24 294,78" fill={accentStripe} />
            <rect x="18" y="66" width="324" height="3.5" fill={accentStripe} />
          </>
        )}
        {pattern === 'wave' && (
          <>
            <path d="M18 62 Q105 46 180 60 T342 56 L342 78 L18 78 Z" fill={primaryStripe} opacity="0.92" />
            <path d="M18 67 Q105 53 180 65 T342 61 L342 68 Q260 72 180 70 T18 72 Z" fill={accentStripe} />
          </>
        )}

        {/* Stainless corrugation lines */}
        {isStainless && (
          <g opacity="0.22">
            {[53, 57, 61, 65, 69, 73].map((y) => (
              <line key={y} x1="18" y1={y} x2="342" y2={y} stroke="#475569" strokeWidth="0.7" />
            ))}
          </g>
        )}

        {/* Metallic / paint lighting sheen */}
        <rect x="18" y="24" width="324" height="54" fill={`url(#${gradId})`} />
      </g>

      {/* Vestibule Doors */}
      {[26, 316].map((dx) => (
        <g key={dx}>
          <rect x={dx} y="30" width="18" height="45" rx="2" fill="#cbd5e1" stroke="#334155" strokeWidth="1" opacity="0.92" />
          <rect x={dx + 3.5} y="35" width="11" height="14" rx="1.5" fill="#1e293b" />
        </g>
      ))}

      {/* Passenger Windows or Power Louvers */}
      {isPower ? (
        [82, 152, 222].map((wx) => (
          <g key={wx}>
            <rect x={wx} y="34" width="46" height="20" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="1" />
            {[38, 42, 46, 50].map((ly) => (
              <line key={ly} x1={wx + 4} y1={ly} x2={wx + 42} y2={ly} stroke="#94a3b8" strokeWidth="1.1" />
            ))}
          </g>
        ))
      ) : (
        Array.from({ length: windowCount }).map((_, wi) => {
          const span = 252;
          const step = span / windowCount;
          const w = isGen2Aero ? Math.min(18, step - 6) : Math.max(16, step - 7);
          const wx = 54 + wi * step + (step - w) / 2;
          return (
            <g key={wi}>
              <rect
                x={wx}
                y="34"
                width={w}
                height={isGen2Aero ? 15 : 17}
                rx={isGen2Aero ? 4 : 2.5}
                fill="#1e293b"
                stroke="#475569"
                strokeWidth="1"
              />
              <line x1={wx + 2} y1="36.5" x2={wx + w - 4} y2="36.5" stroke="#93c5fd" strokeWidth="1.2" opacity="0.45" />
            </g>
          );
        })
      )}

      {/* Operator Text on upper fascia */}
      {operatorText && (
        <text
          x="180"
          y="31.5"
          textAnchor="middle"
          fontSize="6.5"
          fontWeight="800"
          letterSpacing="1.2"
          fill={trainmarkColor}
          fontFamily="sans-serif"
        >
          {operatorText.toUpperCase()}
        </text>
      )}

      {/* Authentic Indonesian Trainmark Stencil */}
      <rect x="54" y="64" width="92" height="10.5" rx="2" fill="#ffffff" opacity="0.72" />
      <text
        x="100"
        y="71.5"
        textAnchor="middle"
        fontSize="7"
        fontWeight="800"
        fill={trainmarkColor}
        fontFamily="monospace"
      >
        {trainmark}
      </text>

      {/* Underframe Equipment */}
      <rect x="26" y="78" width="308" height="5" rx="1" fill="#1e293b" />
      <rect x="132" y="81" width="96" height="8" rx="1.5" fill="#334155" />

      {/* Left & Right Bogies */}
      {[72, 288].map((bx) => (
        <g key={bx} transform={`translate(${bx - 30}, 78)`}>
          <rect x="4" y="2" width="52" height="6" rx="1.5" fill="#1e293b" />
          <circle cx="14" cy="11" r="6.5" fill="#334155" stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="14" cy="11" r="2.6" fill="#94a3b8" />
          <circle cx="46" cy="11" r="6.5" fill="#334155" stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="46" cy="11" r="2.6" fill="#94a3b8" />
          {/* Bogie accent spring indicator */}
          <rect
            x="24"
            y="2.5"
            width="12"
            height="5"
            rx="1.5"
            fill={
              bogieId === 'bogie_k10'
                ? '#0284c7'
                : bogieId === 'bogie_k9'
                  ? '#0f766e'
                  : bogieId === 'bogie_k8'
                    ? '#f37021'
                    : '#64748b'
            }
          />
        </g>
      ))}
    </svg>
  );
}
