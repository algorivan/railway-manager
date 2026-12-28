/**
 * Cities: Skylines-inspired schematic SVG illustrations for every Track Editor & Meja VDU option.
 * Follows `design.md` iconography discipline: crisp vector schematics, semantic accents, zero emojis.
 */

interface IllusProps {
  className?: string;
  size?: number;
}

/* ============================================================================
   1. CITIES: SKYLINES TRACK BUILD MODES
   ============================================================================ */
export function CsStraightIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26" fill="none">
      <line x1="6" y1="20" x2="30" y2="6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="6" y1="20" x2="30" y2="6" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="2 3" />
      <circle cx="6" cy="20" r="3.2" fill="#2ea44f" stroke="#ffffff" strokeWidth="1.2" />
      <circle cx="30" cy="6" r="3.2" fill="#005a9c" stroke="#ffffff" strokeWidth="1.2" />
    </svg>
  );
}

export function CsCurveIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26" fill="none">
      <path d="M5 20 L20 20 L30 6" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.3" strokeDasharray="2.5 2.5" />
      <path d="M5 20 Q20 20 30 6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="5" cy="20" r="2.8" fill="#2ea44f" stroke="#ffffff" strokeWidth="1.1" />
      <rect x="17.5" y="17.5" width="5" height="5" transform="rotate(45 20 20)" fill="#ec7d00" stroke="#ffffff" strokeWidth="1" />
      <circle cx="30" cy="6" r="2.8" fill="#005a9c" stroke="#ffffff" strokeWidth="1.1" />
    </svg>
  );
}

export function CsFreeformIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26" fill="none">
      <path d="M4 19 C11 5, 22 23, 32 7" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="4" cy="19" r="2.6" fill="#2ea44f" stroke="#ffffff" strokeWidth="1" />
      <circle cx="18" cy="14" r="2.2" fill="#ec7d00" stroke="#ffffff" strokeWidth="1" />
      <circle cx="32" cy="7" r="2.6" fill="#005a9c" stroke="#ffffff" strokeWidth="1" />
    </svg>
  );
}

export function CsUpgradeIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26" fill="none">
      <line x1="4" y1="20" x2="24" y2="20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="4" y1="14" x2="24" y2="14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="8" y1="12" x2="8" y2="22" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
      <line x1="14" y1="12" x2="14" y2="22" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
      <line x1="20" y1="12" x2="20" y2="22" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="27" cy="9" r="7" fill="#005a9c" stroke="#ffffff" strokeWidth="1.3" />
      <path d="M27 12.5 V6.2 M24.2 8.8 L27 5.8 L29.8 8.8" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CsBulldozeIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26" fill="none">
      <rect x="6" y="10" width="13" height="8" rx="2" fill="#ec7d00" />
      <rect x="9" y="6" width="8" height="5" rx="1.2" fill="#f59e0b" />
      <rect x="5" y="18" width="16" height="4" rx="2" fill="currentColor" />
      <path d="M21 17 L27 17 L30 9 L26 9 L25 14 L21 14 Z" fill="#c81e2b" />
      <line x1="25" y1="21" x2="32" y2="21" stroke="#c81e2b" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/* ============================================================================
   2. TRACK CONFIGURATION & PROFILE ILLUSTRATIONS
   ============================================================================ */
export function Track1TIllus({ className, size = 34 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.6)} viewBox="0 0 40 24" fill="none">
      <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.8">
        <line x1="7" y1="7" x2="7" y2="17" />
        <line x1="14" y1="7" x2="14" y2="17" />
        <line x1="20" y1="7" x2="20" y2="17" />
        <line x1="26" y1="7" x2="26" y2="17" />
        <line x1="33" y1="7" x2="33" y2="17" />
      </g>
      <line x1="3" y1="10" x2="37" y2="10" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="3" y1="14" x2="37" y2="14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function Track2TIllus({ className, size = 34 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.6)} viewBox="0 0 40 24" fill="none">
      <g stroke="currentColor" strokeOpacity="0.38" strokeWidth="1.4">
        {[8, 16, 24, 32].map((x) => (
          <g key={x}>
            <line x1={x} y1="4" x2={x} y2="10" />
            <line x1={x} y1="14" x2={x} y2="20" />
          </g>
        ))}
      </g>
      <line x1="3" y1="6" x2="37" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="3" y1="8.8" x2="37" y2="8.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="3" y1="15.2" x2="37" y2="15.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="3" y1="18" x2="37" y2="18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Track4TIllus({ className, size = 34 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.6)} viewBox="0 0 40 24" fill="none">
      <line x1="3" y1="4.5" x2="37" y2="4.5" stroke="#005a9c" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="3" y1="8.5" x2="37" y2="8.5" stroke="#005a9c" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="3" y1="15.5" x2="37" y2="15.5" stroke="#ec7d00" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="3" y1="19.5" x2="37" y2="19.5" stroke="#ec7d00" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function TrackLaaIllus({ className, size = 30 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26" fill="none">
      <line x1="7" y1="4" x2="7" y2="22" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="29" y1="4" x2="29" y2="22" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="7" y1="7" x2="29" y2="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7 Q18 12 24 7" stroke="#0284c7" strokeWidth="1.6" />
      <path d="M19 9 L15.5 14.5 H19 L17 19.5" stroke="#ec7d00" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="4" y1="22" x2="32" y2="22" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function GradeFlatIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.65)} viewBox="0 0 36 22" fill="none">
      <path d="M3 16 H33" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M6 12 H30" stroke="#2ea44f" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function GradeMountainIllus({ className, size = 28 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.65)} viewBox="0 0 36 22" fill="none">
      <path d="M4 18 L14 6 L21 13 L26 8 L33 18 Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M4 17 L32 8" stroke="#ec7d00" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/* ============================================================================
   3. CITIES: SKYLINES SNAPPING ILLUSTRATIONS
   ============================================================================ */
export function SnapAngleIllus({ className, size = 20 }: IllusProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M4 19 H20 M4 19 V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M4 19 L17 7" stroke="#ec7d00" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 19 A8 8 0 0 0 9.6 13.4" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.6" />
    </svg>
  );
}

export function SnapLengthIllus({ className, size = 20 }: IllusProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <line x1="3" y1="15" x2="21" y2="15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="4" y1="10" x2="4" y2="19" stroke="currentColor" strokeWidth="2" />
      <line x1="12" y1="12" x2="12" y2="18" stroke="#ec7d00" strokeWidth="2" />
      <line x1="20" y1="10" x2="20" y2="19" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function SnapMagnetIllus({ className, size = 20 }: IllusProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <line x1="3" y1="12" x2="11" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="13" cy="12" r="4" stroke="#ec7d00" strokeWidth="2" />
      <circle cx="13" cy="12" r="1.8" fill="currentColor" />
      <line x1="17" y1="12" x2="21" y2="12" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="2 2" />
    </svg>
  );
}

export function SnapGuideIllus({ className, size = 20 }: IllusProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <line x1="12" y1="3" x2="12" y2="21" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3" />
      <line x1="3" y1="12" x2="21" y2="12" stroke="#ec7d00" strokeWidth="1.8" strokeDasharray="3 3" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  );
}

export function SnapChainIllus({ className, size = 20 }: IllusProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M4 17 L12 11 L20 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="4" cy="17" r="2.4" fill="#2ea44f" />
      <circle cx="12" cy="11" r="2.6" fill="#ec7d00" />
      <circle cx="20" cy="7" r="2.4" fill="#005a9c" />
    </svg>
  );
}

/* ============================================================================
   4. MEJA VDU TRACK ROLES, LENGTHS, PLATFORMS, WESELS & SIGNALS
   ============================================================================ */
export function VduRoleMainlineIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <line x1="2" y1="10" x2="34" y2="10" stroke="currentColor" strokeWidth="3.2" />
      <polygon points="30,6 35,10 30,14" fill="currentColor" />
      <polygon points="6,6 1,10 6,14" fill="currentColor" />
    </svg>
  );
}

export function VduRoleLoopIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <line x1="2" y1="15" x2="34" y2="15" stroke="currentColor" strokeOpacity="0.4" strokeWidth="2.4" />
      <path d="M5 15 L11 6 H25 L31 15" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
    </svg>
  );
}

export function VduRoleStablingIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <line x1="2" y1="15" x2="34" y2="15" stroke="currentColor" strokeOpacity="0.4" strokeWidth="2.4" />
      <path d="M5 15 L11 8 H25 L31 15" stroke="#0f9488" strokeWidth="2.8" strokeLinejoin="round" />
      <rect x="11" y="2.5" width="14" height="4.5" rx="1.4" fill="#0f9488" />
    </svg>
  );
}

export function VduRoleDeadEndIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <line x1="3" y1="10" x2="29" y2="10" stroke="currentColor" strokeWidth="3" />
      <path d="M29 5 V15 M25 5 H29 M25 15 H29" stroke="#c81e2b" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function VduRoleDepotIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <rect x="8" y="3" width="22" height="14" rx="2" fill="#005a9c" fillOpacity="0.18" stroke="#005a9c" strokeWidth="1.5" strokeDasharray="3 2" />
      <line x1="3" y1="10" x2="27" y2="10" stroke="#0284c7" strokeWidth="2.8" />
      <line x1="27" y1="6" x2="27" y2="14" stroke="#c81e2b" strokeWidth="2.2" />
    </svg>
  );
}

export function VduRoleFreightIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <rect x="10" y="3" width="16" height="8" rx="1.2" fill="#ec7d00" fillOpacity="0.85" />
      <line x1="3" y1="14" x2="33" y2="14" stroke="currentColor" strokeWidth="2.8" />
    </svg>
  );
}

export function VduRoleBalaiYasaIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.56)} viewBox="0 0 36 20" fill="none">
      <path d="M8 8 L18 3 L28 8 V17 H8 Z" fill="#ec7d00" fillOpacity="0.2" stroke="#ec7d00" strokeWidth="1.5" />
      <line x1="4" y1="14" x2="26" y2="14" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  );
}

export function VduTrackLenIllus({ factor, className }: { factor: number; className?: string }) {
  const pct = Math.max(0.32, Math.min(1, factor / 1.35));
  const half = Math.round(pct * 14);
  return (
    <svg className={className} width="32" height="14" viewBox="0 0 32 14" fill="none">
      <line x1="2" y1="7" x2="30" y2="7" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
      <line x1={16 - half} y1="7" x2={16 + half} y2="7" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx={16 - half} cy="7" r="2" fill="#ec7d00" />
      <circle cx={16 + half} cy="7" r="2" fill="#ec7d00" />
    </svg>
  );
}

export function VduPlatIslandIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.6)} viewBox="0 0 36 22" fill="none">
      <line x1="3" y1="4" x2="33" y2="4" stroke="currentColor" strokeWidth="2.2" />
      <rect x="7" y="8" width="22" height="6" rx="1.5" fill="#ec7d00" fillOpacity="0.85" />
      <line x1="3" y1="18" x2="33" y2="18" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function VduPlatSideIllus({ className, size = 32 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.6)} viewBox="0 0 36 22" fill="none">
      <rect x="6" y="4" width="24" height="6" rx="1.5" fill="#ec7d00" fillOpacity="0.85" />
      <line x1="3" y1="15" x2="33" y2="15" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  );
}

export function VduWeselTurnoutIllus({ className, size = 30 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.62)} viewBox="0 0 34 22" fill="none">
      <line x1="2" y1="16" x2="32" y2="16" stroke="currentColor" strokeWidth="2.4" />
      <path d="M10 16 L22 6 H32" stroke="#ec7d00" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10" cy="16" r="2.4" fill="#facc15" />
    </svg>
  );
}

export function VduWeselScissorIllus({ className, size = 30 }: IllusProps) {
  return (
    <svg className={className} width={size} height={Math.round(size * 0.62)} viewBox="0 0 34 22" fill="none">
      <line x1="2" y1="5" x2="32" y2="5" stroke="currentColor" strokeWidth="2.2" />
      <line x1="2" y1="17" x2="32" y2="17" stroke="currentColor" strokeWidth="2.2" />
      <line x1="9" y1="5" x2="25" y2="17" stroke="#ec7d00" strokeWidth="2.4" />
      <line x1="9" y1="17" x2="25" y2="5" stroke="#005a9c" strokeWidth="2.4" />
    </svg>
  );
}

export function VduSignalIllus({
  kind,
  className,
  size = 28,
}: {
  kind: 'starter' | 'home' | 'shunt';
  className?: string;
  size?: number;
}) {
  const c1 = kind === 'home' ? '#c81e2b' : kind === 'shunt' ? '#f8fafc' : '#2ea44f';
  const c2 = kind === 'home' ? '#ec7d00' : '#c81e2b';
  return (
    <svg className={className} width={size} height={Math.round(size * 0.64)} viewBox="0 0 32 20" fill="none">
      <line x1="4" y1="16" x2="28" y2="16" stroke="currentColor" strokeOpacity="0.4" strokeWidth="2" />
      <line x1="16" y1="16" x2="16" y2="9" stroke="currentColor" strokeWidth="2" />
      <rect x="7" y="3" width="18" height="9" rx="4.5" fill="#1b2a41" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="12.5" cy="7.5" r="2.4" fill={c1} />
      <circle cx="19.5" cy="7.5" r="2.4" fill={c2} />
    </svg>
  );
}
