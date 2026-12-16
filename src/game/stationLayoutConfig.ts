import { getStationMainlineMapping } from '../sim/facilities';
import type { Station } from '../sim/types';

export type EmplasemenVerificationStatus = 'reference' | 'schematic';

export type EmplasemenTrackRole =
  | 'mainline'
  | 'passing_loop'
  | 'dead_end'
  | 'depot_siding';

export interface StationTrackSpec {
  /** Logical 1-based passenger track number (omitted for depot_siding & non-passenger dead-end stubs) */
  trackNo?: number;
  /** Display label ('I', 'II', ... for passenger tracks; 'D1'..'D3' for depot sidings; 'B1' for stabling stubs) */
  label: string;
  role: EmplasemenTrackRole;
  /**
   * Lateral slot position around station axis 0:
   * - Double-track straight mainlines ALWAYS sit at exact -0.5 and +0.5 (continuous, never split!)
   * - Single-track straight mainline ALWAYS sits at exact 0.0
   * - Side passing loops & depot/stub sidings branch outside the mainlines
   */
  slotIndex: number;
  /** 'both' = rejoins mainline at left & right throats; 'left' | 'right' = dead-end stub connected at one end */
  connectsAt: 'both' | 'left' | 'right';
  /** Slot index of the parent track this turnout branches from */
  parentSlotIndex?: number;
  /** Optional relative length factor (default 1.0 of platformHalfLen) */
  lengthFactor?: number;
}

export interface StationPlatformSpec {
  id: string;
  kind: 'island' | 'side';
  /** Lateral slot position of platform center */
  slotCenter: number;
  /** Platform width as a multiplier of base track pitch */
  widthFactor: number;
  /** Passenger track numbers served by this platform (NEVER includes depot_siding!) */
  servesTracks: number[];
}

export interface StationWeselSpec {
  id: string;
  end: 'left' | 'right';
  kind: 'turnout' | 'scissor_upper' | 'scissor_lower' | 'depot_lead';
  fromSlot: number;
  toSlot: number;
  targetTrackNo?: number;
  targetLabel?: string;
}

export interface IntegratedDepotSpec {
  label: string;
  connectEnd: 'left' | 'right';
  sidingLabels: string[];
  side: 'top' | 'bottom';
  /** Has covered workshop shed on first siding */
  hasShed: boolean;
}

export type StationLayoutVariantId =
  | 'double_island_2j'
  | 'double_side_2j'
  | 'double_hub_3j'
  | 'double_hub_4j'
  | 'double_hub_5j'
  | 'double_hub_6j'
  | 'small_loop_2j'
  | 'small_bilateral_3j'
  | 'small_oneside_multi_4j'
  | 'single_hub_3j'
  | 'single_hub_4j'
  | 'malang_integrated_depot';

export interface StationLayoutConfig {
  id: string;
  stationId: string;
  variant: StationLayoutVariantId;
  /** 'reference' when aligned to verified map references; 'schematic' when unverified/generic */
  verification: EmplasemenVerificationStatus;
  isDoubleTrack: boolean;
  mainlineCount: 1 | 2;
  /** True when the station's Depo tracks live inside the same station complex (e.g. Malang Kota Baru) */
  integratedDepot?: IntegratedDepotSpec;
  tracks: StationTrackSpec[];
  platforms: StationPlatformSpec[];
  wesels: StationWeselSpec[];
}

interface StationLayoutOverride {
  variant?: StationLayoutVariantId;
  verification: EmplasemenVerificationStatus;
  doubleTrackPlatformStyle?: 'island' | 'side';
  integratedDepot?: IntegratedDepotSpec;
  includeDeadEndStub?: 'left' | 'right';
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
export function toRomanNumeral(n: number): string {
  return ROMAN[n - 1] ?? String(n);
}

/**
 * Per-station reusable layout registry.
 * - Stations present in the provided Jakarta & Solo Balapan references are marked `verification: 'reference'`.
 * - Stations whose exact physical track plan is not yet verified are explicitly marked `verification: 'schematic'`.
 * - Malang Kota Baru (`ML`) configures its Depo directly inside the station complex (dedicated `D1..D3` sidings,
 *   no passenger platforms, never a passenger stop target).
 */
export const STATION_LAYOUT_OVERRIDES: Readonly<Record<string, StationLayoutOverride>> = {
  // Reference Jakarta & Jabodetabek stations
  JAKK: { variant: 'double_hub_6j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  KPB: { variant: 'double_hub_3j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  AC: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  TPK: { variant: 'double_hub_6j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  DU: { variant: 'double_hub_3j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  THB: { variant: 'double_hub_3j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  SUD: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  GMR: { variant: 'double_hub_6j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  PSE: { variant: 'double_hub_6j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  MRI: { variant: 'double_hub_3j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  TBT: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  JNG: { variant: 'double_hub_3j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  KLD: { variant: 'double_island_2j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  PLM: { variant: 'double_side_2j', verification: 'reference', doubleTrackPlatformStyle: 'side' },

  // Reference Solo Balapan hub
  SLO: { variant: 'double_hub_6j', verification: 'reference', doubleTrackPlatformStyle: 'island' },

  // Malang Kota Baru: Integrated Depo tracks INSIDE the same station complex!
  ML: {
    variant: 'malang_integrated_depot',
    verification: 'schematic',
    integratedDepot: {
      label: 'DEPO ML',
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2', 'D3'],
      side: 'bottom',
      hasShed: true,
    },
  },

  // Schematic double-track side-platform examples
  JUA: { variant: 'double_side_2j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  GDD: { variant: 'double_island_2j', verification: 'schematic', doubleTrackPlatformStyle: 'island' },
  CKI: { variant: 'double_side_2j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  MGB: { variant: 'double_side_2j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  KMO: { variant: 'double_island_2j', verification: 'schematic', doubleTrackPlatformStyle: 'island' },
  CUK: { variant: 'double_side_2j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  TB: { variant: 'double_side_2j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },

  // Schematic small single-track station variations (bilateral & >2 one-side branches + stabling stub)
  PLR: { variant: 'small_loop_2j', verification: 'schematic' },
  CMI: { variant: 'small_bilateral_3j', verification: 'schematic' },
  PDL: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
  CLL: { variant: 'small_bilateral_3j', verification: 'schematic' },
  CBI: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'right' },
  GRT: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
  PB: { variant: 'small_bilateral_3j', verification: 'schematic' },
  KBR: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
};

/** Returns true if this station houses its Depo inside the main station emplasemen complex (e.g. Malang Kota Baru). */
export function stationHasIntegratedDepot(stationId: string): boolean {
  return Boolean(STATION_LAYOUT_OVERRIDES[stationId]?.integratedDepot);
}

/** Deterministic string hash for assigning varied schematic generic layouts consistently per station ID */
function hashStationId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Builds standard straight wesel turnouts for all passing loops, dead-end stubs, depot sidings,
 * and optional scissor crossovers on multi-track double-track hubs.
 */
function buildWeselsFromTracks(
  tracks: StationTrackSpec[],
  isDoubleTrack: boolean,
  includeScissor: boolean
): StationWeselSpec[] {
  const wesels: StationWeselSpec[] = [];
  const mainTracks = tracks.filter((t) => t.role === 'mainline');
  const topMain = mainTracks[0] ?? tracks[0];
  const botMain = mainTracks[mainTracks.length - 1] ?? tracks[tracks.length - 1];

  let leftIdx = 1;
  let rightIdx = 1;

  for (const t of tracks) {
    if (t.role === 'mainline') continue;
    const parentSlot =
      t.parentSlotIndex !== undefined
        ? t.parentSlotIndex
        : t.slotIndex < 0
          ? topMain.slotIndex
          : botMain.slotIndex;
    const kind: StationWeselSpec['kind'] = t.role === 'depot_siding' ? 'depot_lead' : 'turnout';

    if (t.connectsAt === 'both' || t.connectsAt === 'left') {
      wesels.push({
        id: `W${leftIdx}A`,
        end: 'left',
        kind,
        fromSlot: parentSlot,
        toSlot: t.slotIndex,
        targetTrackNo: t.trackNo,
        targetLabel: t.label,
      });
      leftIdx++;
    }
    if (t.connectsAt === 'both' || t.connectsAt === 'right') {
      wesels.push({
        id: `W${rightIdx}B`,
        end: 'right',
        kind,
        fromSlot: parentSlot,
        toSlot: t.slotIndex,
        targetTrackNo: t.trackNo,
        targetLabel: t.label,
      });
      rightIdx++;
    }
  }

  // Scissor crossover on double-track stations with >= 3 tracks or explicit hubs
  if (includeScissor && isDoubleTrack && mainTracks.length >= 2 && topMain !== botMain) {
    wesels.push(
      {
        id: 'W5A',
        end: 'left',
        kind: 'scissor_upper',
        fromSlot: topMain.slotIndex,
        toSlot: botMain.slotIndex,
      },
      {
        id: 'W6A',
        end: 'left',
        kind: 'scissor_lower',
        fromSlot: botMain.slotIndex,
        toSlot: topMain.slotIndex,
      },
      {
        id: 'W7A',
        end: 'right',
        kind: 'scissor_upper',
        fromSlot: topMain.slotIndex,
        toSlot: botMain.slotIndex,
      },
      {
        id: 'W8A',
        end: 'right',
        kind: 'scissor_lower',
        fromSlot: botMain.slotIndex,
        toSlot: topMain.slotIndex,
      }
    );
  }

  return wesels;
}

/**
 * Resolves the complete, data-driven `StationLayoutConfig` for any station on the Java map.
 * - Uses per-station overrides when registered (`STATION_LAYOUT_OVERRIDES`).
 * - Falls back to deterministic schematic generic layouts separating mainlines, platforms, and wesels.
 * - Strictly preserves continuous parallel mainlines (±0.5 on double-track, 0.0 on single-track) and aligns
 *   passenger track numbers with `getStationMainlineMapping`!
 */
export function resolveStationLayoutConfig(
  station: Pick<Station, 'id' | 'stationClass' | 'platformCount'>,
  isDoubleTrack: boolean,
  logicalPlatformCount: number
): StationLayoutConfig {
  const override = STATION_LAYOUT_OVERRIDES[station.id];
  const verification: EmplasemenVerificationStatus = override?.verification ?? 'schematic';
  const h = hashStationId(station.id);

  // 1. Special Case: Malang Kota Baru (`ML`) — Integrated In-Complex Depo Emplasemen!
  if (override?.integratedDepot) {
    const dep = override.integratedDepot;
    const passengerCount = Math.max(3, Math.min(4, logicalPlatformCount));
    const map = getStationMainlineMapping(passengerCount, isDoubleTrack);
    const tracks: StationTrackSpec[] = [];
    const platforms: StationPlatformSpec[] = [];

    if (isDoubleTrack) {
      // Continuous double-track mainlines + side passing loops
      const slotByTrack = new Map<number, number>([
        [map.negMainTrack, -0.5],
        [map.posMainTrack, 0.5],
      ]);
      map.negSideTracks.forEach((tn, idx) => slotByTrack.set(tn, -0.5 - (idx + 1)));
      map.posSideTracks.forEach((tn, idx) => slotByTrack.set(tn, 0.5 + (idx + 1)));
      for (let tn = 1; tn <= passengerCount; tn++) {
        const isMain = map.mainlineTracks.includes(tn);
        tracks.push({
          trackNo: tn,
          label: toRomanNumeral(tn),
          role: isMain ? 'mainline' : 'passing_loop',
          slotIndex: slotByTrack.get(tn) ?? 0,
          connectsAt: 'both',
        });
      }
      platforms.push(
        {
          id: 'PERON_1',
          kind: 'island',
          slotCenter: -1.0,
          widthFactor: 0.56,
          servesTracks: [1, 2],
        },
        {
          id: 'PERON_2',
          kind: 'side',
          slotCenter: 0.96,
          widthFactor: 0.42,
          servesTracks: [3],
        }
      );
    } else {
      // Single-track Malang Kota Baru: Track II straight mainline (0.0) + Track I (-1.0) & Track III (+1.0) loops
      tracks.push(
        { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0 },
        { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
        { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0 }
      );
      platforms.push(
        { id: 'PERON_1', kind: 'island', slotCenter: -0.5, widthFactor: 0.56, servesTracks: [1, 2] },
        { id: 'PERON_2', kind: 'side', slotCenter: 1.44, widthFactor: 0.40, servesTracks: [3] }
      );
    }

    // Dedicated in-complex Depo sidings (D1, D2, D3) — visually separated on `dep.side`, NO passenger PERON!
    const sign = dep.side === 'top' ? -1 : 1;
    const maxPassengerAbs = Math.max(...tracks.map((t) => Math.abs(t.slotIndex)));
    const depotBaseSlot = sign * (maxPassengerAbs + 1.15);
    const depotAnchorSlot = sign > 0
      ? Math.max(...tracks.map((t) => t.slotIndex))
      : Math.min(...tracks.map((t) => t.slotIndex));

    dep.sidingLabels.forEach((lbl, idx) => {
      const slot = depotBaseSlot + sign * (idx * 0.78);
      tracks.push({
        // Intentionally NO trackNo -> NEVER a passenger stop platform!
        label: lbl,
        role: 'depot_siding',
        slotIndex: slot,
        connectsAt: dep.connectEnd,
        parentSlotIndex: idx === 0 ? depotAnchorSlot : depotBaseSlot,
        lengthFactor: 0.92,
      });
    });

    return {
      id: `${station.id}_malang_depo`,
      stationId: station.id,
      variant: 'malang_integrated_depot',
      verification,
      isDoubleTrack,
      mainlineCount: isDoubleTrack ? 2 : 1,
      integratedDepot: dep,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, isDoubleTrack, isDoubleTrack),
    };
  }

  // 2. Double-Track Stations (Continuous Parallel Mainlines ALWAYS at -0.5 and +0.5!)
  if (isDoubleTrack) {
    const visualCount =
      station.stationClass === 'kecil'
        ? Math.max(2, Math.min(3, logicalPlatformCount))
        : station.stationClass === 'menengah'
          ? Math.max(3, Math.min(6, logicalPlatformCount))
          : Math.max(4, Math.min(6, logicalPlatformCount));

    const map = getStationMainlineMapping(visualCount, true);
    const slotByTrack = new Map<number, number>([
      [map.negMainTrack, -0.5],
      [map.posMainTrack, 0.5],
    ]);
    map.negSideTracks.forEach((tn, idx) => slotByTrack.set(tn, -0.5 - (idx + 1)));
    map.posSideTracks.forEach((tn, idx) => slotByTrack.set(tn, 0.5 + (idx + 1)));

    const tracks: StationTrackSpec[] = [];
    for (let tn = 1; tn <= visualCount; tn++) {
      const isMain = map.mainlineTracks.includes(tn);
      tracks.push({
        trackNo: tn,
        label: toRomanNumeral(tn),
        role: isMain ? 'mainline' : 'passing_loop',
        slotIndex: slotByTrack.get(tn) ?? 0,
        connectsAt: 'both',
      });
    }

    const platforms: StationPlatformSpec[] = [];
    let variant: StationLayoutVariantId;

    if (visualCount === 2) {
      // Double-track 2J variation: continuous twin tracks with EITHER center island PERON OR outer side PERONs!
      const style: 'island' | 'side' =
        override?.doubleTrackPlatformStyle ?? (h % 2 === 0 ? 'island' : 'side');
      variant = style === 'side' ? 'double_side_2j' : 'double_island_2j';
      if (style === 'side') {
        platforms.push(
          { id: 'PERON_1', kind: 'side', slotCenter: -0.98, widthFactor: 0.44, servesTracks: [1] },
          { id: 'PERON_2', kind: 'side', slotCenter: 0.98, widthFactor: 0.44, servesTracks: [2] }
        );
      } else {
        platforms.push({
          id: 'PERON_1',
          kind: 'island',
          slotCenter: 0,
          widthFactor: 0.54,
          servesTracks: [1, 2],
        });
      }
    } else if (visualCount === 3) {
      variant = 'double_hub_3j';
      platforms.push(
        { id: 'PERON_1', kind: 'island', slotCenter: -1.0, widthFactor: 0.56, servesTracks: [1, 2] },
        { id: 'PERON_2', kind: 'side', slotCenter: 0.96, widthFactor: 0.42, servesTracks: [3] }
      );
    } else {
      variant =
        visualCount === 4
          ? 'double_hub_4j'
          : visualCount === 5
            ? 'double_hub_5j'
            : 'double_hub_6j';
      for (let i = 0; i + 1 < tracks.length; i += 2) {
        const a = tracks[i];
        const b = tracks[i + 1];
        platforms.push({
          id: `PERON_${i / 2 + 1}`,
          kind: 'island',
          slotCenter: (a.slotIndex + b.slotIndex) * 0.5,
          widthFactor: 0.56,
          servesTracks: [a.trackNo!, b.trackNo!],
        });
      }
      if (tracks.length % 2 === 1) {
        const last = tracks[tracks.length - 1];
        platforms.push({
          id: 'PERON_SIDE',
          kind: 'side',
          slotCenter: last.slotIndex + 0.46,
          widthFactor: 0.40,
          servesTracks: [last.trackNo!],
        });
      }
    }

    // Optional dead-end stabling siding on configured hubs
    if (override?.includeDeadEndStub) {
      const topSlot = Math.min(...tracks.map((t) => t.slotIndex));
      tracks.push({
        label: 'B1',
        role: 'dead_end',
        slotIndex: topSlot - 0.95,
        connectsAt: override.includeDeadEndStub,
        parentSlotIndex: topSlot,
        lengthFactor: 0.72,
      });
    }

    return {
      id: `${station.id}_${variant}`,
      stationId: station.id,
      variant,
      verification,
      isDoubleTrack: true,
      mainlineCount: 2,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, true, visualCount >= 3 || station.stationClass !== 'kecil'),
    };
  }

  // 3. Single-Track Stations (Straight Mainline ALWAYS at 0.0 + rich small-station loop variations!)
  const baseVisual =
    station.stationClass === 'kecil'
      ? Math.max(2, Math.min(3, logicalPlatformCount))
      : station.stationClass === 'menengah'
        ? Math.max(3, Math.min(4, logicalPlatformCount))
        : Math.max(4, Math.min(6, logicalPlatformCount));

  // Small station variations: standard 2J loop, bilateral left+right loops, or >2 loops on one (left/top) side!
  if (station.stationClass === 'kecil') {
    const chosenVariant: StationLayoutVariantId =
      override?.variant ??
      (baseVisual >= 3
        ? h % 2 === 0
          ? 'small_bilateral_3j'
          : 'small_oneside_multi_4j'
        : h % 3 === 0
          ? 'small_loop_2j'
          : h % 3 === 1
            ? 'small_bilateral_3j'
            : 'small_oneside_multi_4j');

    if (chosenVariant === 'small_oneside_multi_4j') {
      // > 2 branches on ONE side (3 passing loops on left/top side: -1, -2, -3), ALL rejoining mainline at both ends!
      // Track 1 stays at 0.0 (straight mainline when logical <= 2) or Track 2 at 0.0 (when logical >= 3)!
      const tracks: StationTrackSpec[] =
        logicalPlatformCount <= 2
          ? [
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { label: 'III', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: -3.0, connectsAt: 'both', parentSlotIndex: -2.0 },
            ]
          : [
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: -3.0, connectsAt: 'both', parentSlotIndex: -2.0 },
            ];

      // Optional dead-end stabling/parking stub on outer side
      const stubEnd = override?.includeDeadEndStub ?? (h % 2 === 0 ? 'left' : undefined);
      if (stubEnd) {
        tracks.push({
          label: 'B1',
          role: 'dead_end',
          slotIndex: 0.95,
          connectsAt: stubEnd,
          parentSlotIndex: 0.0,
          lengthFactor: 0.72,
        });
      }

      tracks.sort((a, b) => a.slotIndex - b.slotIndex);
      const platforms: StationPlatformSpec[] = [
        { id: 'PERON_1', kind: 'island', slotCenter: -0.5, widthFactor: 0.54, servesTracks: [1, 2] },
      ];
      return {
        id: `${station.id}_small_oneside_multi_4j`,
        stationId: station.id,
        variant: 'small_oneside_multi_4j',
        verification,
        isDoubleTrack: false,
        mainlineCount: 1,
        tracks,
        platforms,
        wesels: buildWeselsFromTracks(tracks, false, false),
      };
    }

    if (chosenVariant === 'small_bilateral_3j') {
      // Passing loops on BOTH left/top (-1.0) AND right/bottom (+1.0) sides, both rejoining mainline (0.0) at both ends!
      const tracks: StationTrackSpec[] =
        logicalPlatformCount <= 2
          ? [
              { label: 'III', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
            ]
          : [
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
            ];
      const platforms: StationPlatformSpec[] = [
        { id: 'PERON_1', kind: 'island', slotCenter: 0.5, widthFactor: 0.54, servesTracks: [1, 2] },
      ];
      return {
        id: `${station.id}_small_bilateral_3j`,
        stationId: station.id,
        variant: 'small_bilateral_3j',
        verification,
        isDoubleTrack: false,
        mainlineCount: 1,
        tracks,
        platforms,
        wesels: buildWeselsFromTracks(tracks, false, false),
      };
    }

    // Standard compact 2J single-track halt: Track I (0.0 mainline) + Track II (+1.0 passing loop)
    const tracks: StationTrackSpec[] = [
      { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
      { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
    ];
    const platforms: StationPlatformSpec[] = [
      { id: 'PERON_1', kind: 'island', slotCenter: 0.5, widthFactor: 0.54, servesTracks: [1, 2] },
    ];
    return {
      id: `${station.id}_small_loop_2j`,
      stationId: station.id,
      variant: 'small_loop_2j',
      verification,
      isDoubleTrack: false,
      mainlineCount: 1,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, false, false),
    };
  }

  // Single-track Menengah / Besar stations (3J..6J)
  const map = getStationMainlineMapping(baseVisual, false);
  const slotByTrack = new Map<number, number>([[map.posMainTrack, 0.0]]);
  map.negSideTracks.forEach((tn, idx) => slotByTrack.set(tn, -(idx + 1)));
  map.posSideTracks.forEach((tn, idx) => slotByTrack.set(tn, idx + 1));

  const tracks: StationTrackSpec[] = [];
  for (let tn = 1; tn <= baseVisual; tn++) {
    const isMain = map.mainlineTracks.includes(tn);
    tracks.push({
      trackNo: tn,
      label: toRomanNumeral(tn),
      role: isMain ? 'mainline' : 'passing_loop',
      slotIndex: slotByTrack.get(tn) ?? 0,
      connectsAt: 'both',
    });
  }
  tracks.sort((a, b) => a.slotIndex - b.slotIndex);

  const platforms: StationPlatformSpec[] = [];
  if (baseVisual === 3) {
    platforms.push(
      { id: 'PERON_1', kind: 'island', slotCenter: -0.5, widthFactor: 0.56, servesTracks: [1, 2] },
      { id: 'PERON_2', kind: 'side', slotCenter: 1.44, widthFactor: 0.40, servesTracks: [3] }
    );
  } else {
    for (let i = 0; i + 1 < tracks.length; i += 2) {
      const a = tracks[i];
      const b = tracks[i + 1];
      platforms.push({
        id: `PERON_${i / 2 + 1}`,
        kind: 'island',
        slotCenter: (a.slotIndex + b.slotIndex) * 0.5,
        widthFactor: 0.56,
        servesTracks: [a.trackNo!, b.trackNo!],
      });
    }
  }

  const variant: StationLayoutVariantId = baseVisual <= 3 ? 'single_hub_3j' : 'single_hub_4j';
  return {
    id: `${station.id}_${variant}`,
    stationId: station.id,
    variant,
    verification,
    isDoubleTrack: false,
    mainlineCount: 1,
    tracks,
    platforms,
    wesels: buildWeselsFromTracks(tracks, false, false),
  };
}
