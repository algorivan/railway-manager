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
  | 'double_small_island_4j'
  | 'double_small_side_4j'
  | 'double_small_oneside_4j'
  | 'double_hub_4j'
  | 'double_hub_5j'
  | 'double_hub_6j'
  | 'double_hub_8j'
  | 'small_bilateral_4j'
  | 'small_oneside_multi_4j'
  | 'single_hub_4j'
  | 'single_hub_5j'
  | 'single_hub_7j'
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

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV'];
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
  JAKK: { variant: 'double_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  KPB: { variant: 'double_hub_5j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  AC: { variant: 'double_small_island_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  TPK: { variant: 'double_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  DU: { variant: 'double_hub_5j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  THB: { variant: 'double_hub_5j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  SUD: { variant: 'double_small_side_4j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  GMR: { variant: 'double_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  PSE: { variant: 'double_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  MRI: { variant: 'double_hub_5j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  TBT: { variant: 'double_small_side_4j', verification: 'reference', doubleTrackPlatformStyle: 'side' },
  JNG: { variant: 'double_small_island_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  KLD: { variant: 'double_small_island_4j', verification: 'reference', doubleTrackPlatformStyle: 'island' },
  PLM: { variant: 'double_small_side_4j', verification: 'reference', doubleTrackPlatformStyle: 'side' },

  // Reference Solo Balapan hub
  SLO: { variant: 'double_hub_8j', verification: 'reference', doubleTrackPlatformStyle: 'island' },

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

  // Schematic double-track small station variations (4J minimum with island or outer side PERONs)
  JUA: { variant: 'double_small_side_4j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  GDD: { variant: 'double_small_island_4j', verification: 'schematic', doubleTrackPlatformStyle: 'island' },
  CKI: { variant: 'double_small_side_4j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  MGB: { variant: 'double_small_side_4j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  KMO: { variant: 'double_small_island_4j', verification: 'schematic', doubleTrackPlatformStyle: 'island' },
  CUK: { variant: 'double_small_side_4j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },
  TB: { variant: 'double_small_side_4j', verification: 'schematic', doubleTrackPlatformStyle: 'side' },

  // Schematic small single-track station variations (all >= 4J: bilateral kiri-kanan OR one-side kiri-kiri)
  PLR: { variant: 'small_bilateral_4j', verification: 'schematic' },
  CMI: { variant: 'small_bilateral_4j', verification: 'schematic' },
  PDL: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
  CLL: { variant: 'small_bilateral_4j', verification: 'schematic' },
  CBI: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'right' },
  GRT: { variant: 'small_oneside_multi_4j', verification: 'schematic', includeDeadEndStub: 'left' },
  PB: { variant: 'small_bilateral_4j', verification: 'schematic' },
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
 * - Guarantees:
 *   - Every `kecil` station has at least 4 emplasemen tracks (for single-track: 1 mainline + 3 side loops in
 *     either bilateral kiri-kanan or one-side kiri-kiri formation; for double-track: 2 mainlines + 2 side loops).
 *   - Every `besar` station has at least 6 additional tracks besides the mainline(s) (8+ double-track, 7+ single-track).
 *   - Every branching track specifies its exact adjacent `parentSlotIndex` for 100% connected ladder wesels.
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
    const passengerCount = Math.max(4, Math.min(6, logicalPlatformCount));
    const map = getStationMainlineMapping(passengerCount, isDoubleTrack);
    const tracks: StationTrackSpec[] = [];
    const platforms: StationPlatformSpec[] = [];

    if (isDoubleTrack) {
      // Continuous double-track mainlines + balanced side passing loops
      const slotByTrack = new Map<number, number>([
        [map.negMainTrack, -0.5],
        [map.posMainTrack, 0.5],
      ]);
      map.negSideTracks.forEach((tn, idx) => slotByTrack.set(tn, -0.5 - (idx + 1)));
      map.posSideTracks.forEach((tn, idx) => slotByTrack.set(tn, 0.5 + (idx + 1)));
      for (let tn = 1; tn <= passengerCount; tn++) {
        const isMain = map.mainlineTracks.includes(tn);
        const slot = slotByTrack.get(tn) ?? 0;
        const parentSlot = isMain
          ? undefined
          : slot < 0
            ? slot + 1
            : slot - 1;
        tracks.push({
          trackNo: tn,
          label: toRomanNumeral(tn),
          role: isMain ? 'mainline' : 'passing_loop',
          slotIndex: slot,
          connectsAt: 'both',
          parentSlotIndex: parentSlot,
        });
      }
      tracks.sort((a, b) => a.slotIndex - b.slotIndex);
      for (let i = 0; i + 1 < tracks.length; i += 2) {
        const a = tracks[i];
        const b = tracks[i + 1];
        const served = [a.trackNo, b.trackNo].filter((n): n is number => typeof n === 'number');
        if (served.length > 0) {
          platforms.push({
            id: `PERON_${i / 2 + 1}`,
            kind: 'island',
            slotCenter: (a.slotIndex + b.slotIndex) * 0.5,
            widthFactor: 0.54,
            servesTracks: served,
          });
        }
      }
    } else {
      // Single-track Malang Kota Baru: Track II straight mainline (0.0) + 3 loops (-1.0, +1.0, +2.0)
      tracks.push(
        { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
        { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
        { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
        {
          ...(logicalPlatformCount >= 4 ? { trackNo: 4 } : {}),
          label: 'IV',
          role: 'passing_loop',
          slotIndex: 2.0,
          connectsAt: 'both',
          parentSlotIndex: 1.0,
        }
      );
      platforms.push(
        { id: 'PERON_1', kind: 'island', slotCenter: -0.5, widthFactor: 0.54, servesTracks: [1, 2] },
        { id: 'PERON_2', kind: 'side', slotCenter: 1.44, widthFactor: 0.40, servesTracks: [3] }
      );
    }

    // Dedicated in-complex Depo sidings (D1, D2, D3) — visually separated on `dep.side`, NO passenger PERON!
    // Chained in a clean connected ladder: outerPassenger -> D1 -> D2 -> D3!
    const sign = dep.side === 'top' ? -1 : 1;
    const maxPassengerAbs = Math.max(...tracks.map((t) => Math.abs(t.slotIndex)));
    const depotBaseSlot = sign * (maxPassengerAbs + 1.15);
    const depotAnchorSlot =
      sign > 0
        ? Math.max(...tracks.map((t) => t.slotIndex))
        : Math.min(...tracks.map((t) => t.slotIndex));

    let prevDepotSlot = depotAnchorSlot;
    dep.sidingLabels.forEach((lbl, idx) => {
      const slot = depotBaseSlot + sign * (idx * 0.78);
      tracks.push({
        // Intentionally NO trackNo -> NEVER a passenger stop platform!
        label: lbl,
        role: 'depot_siding',
        slotIndex: slot,
        connectsAt: dep.connectEnd,
        parentSlotIndex: prevDepotSlot,
        lengthFactor: 0.92,
      });
      prevDepotSlot = slot;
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
    // Small double-track stations: ALWAYS >= 4 emplasemen tracks (2 mainlines + >= 2 side passing loops)!
    if (station.stationClass === 'kecil') {
      const visualCount = Math.max(4, Math.min(6, logicalPlatformCount));
      const logicalTracks = Math.max(2, Math.min(visualCount, logicalPlatformCount));
      const map = getStationMainlineMapping(logicalTracks, true);
      const style: 'island' | 'side' =
        override?.doubleTrackPlatformStyle ?? (h % 2 === 0 ? 'island' : 'side');
      const useOneSide =
        override?.variant === 'double_small_oneside_4j' ||
        (!override?.variant && !override?.doubleTrackPlatformStyle && h % 3 === 2);

      const tracks: StationTrackSpec[] = [
        {
          trackNo: map.negMainTrack,
          label: toRomanNumeral(map.negMainTrack),
          role: 'mainline',
          slotIndex: -0.5,
          connectsAt: 'both',
        },
        {
          trackNo: map.posMainTrack,
          label: toRomanNumeral(map.posMainTrack),
          role: 'mainline',
          slotIndex: 0.5,
          connectsAt: 'both',
        },
      ];

      // Build side passing loop pool (first logical side tracks, then extra emplasemen loops to reach visualCount >= 4)
      const sideEntries: Array<{ trackNo?: number; label: string }> = [];
      const usedNums = new Set<number>(map.mainlineTracks);
      for (const tn of [...map.negSideTracks, ...map.posSideTracks]) {
        sideEntries.push({ trackNo: tn, label: toRomanNumeral(tn) });
        usedNums.add(tn);
      }
      let nextLabelNo = 1;
      while (tracks.length + sideEntries.length < visualCount) {
        while (usedNums.has(nextLabelNo)) nextLabelNo++;
        sideEntries.push({ label: toRomanNumeral(nextLabelNo) });
        usedNums.add(nextLabelNo);
        nextLabelNo++;
      }

      if (useOneSide) {
        // Kiri-kiri formation: all side loops stacked on left/top (-1.5, -2.5, ...)
        sideEntries.forEach((entry, idx) => {
          const slot = -0.5 - (idx + 1);
          tracks.push({
            ...entry,
            role: 'passing_loop',
            slotIndex: slot,
            connectsAt: 'both',
            parentSlotIndex: slot + 1,
          });
        });
      } else {
        // Kiri-kanan bilateral formation: balanced loops on both sides (-1.5, +1.5, ...)
        let negDepth = 0;
        let posDepth = 0;
        sideEntries.forEach((entry, idx) => {
          if (idx % 2 === 0) {
            negDepth++;
            const slot = -0.5 - negDepth;
            tracks.push({
              ...entry,
              role: 'passing_loop',
              slotIndex: slot,
              connectsAt: 'both',
              parentSlotIndex: slot + 1,
            });
          } else {
            posDepth++;
            const slot = 0.5 + posDepth;
            tracks.push({
              ...entry,
              role: 'passing_loop',
              slotIndex: slot,
              connectsAt: 'both',
              parentSlotIndex: slot - 1,
            });
          }
        });
      }

      tracks.sort((a, b) => a.slotIndex - b.slotIndex);

      const platforms: StationPlatformSpec[] = [];
      let variant: StationLayoutVariantId;
      if (useOneSide) {
        variant = 'double_small_oneside_4j';
        platforms.push({
          id: 'PERON_1',
          kind: 'island',
          slotCenter: 0,
          widthFactor: 0.52,
          servesTracks: [map.negMainTrack, map.posMainTrack],
        });
      } else if (style === 'side') {
        variant = 'double_small_side_4j';
        const minSlot = Math.min(...tracks.map((t) => t.slotIndex));
        const maxSlot = Math.max(...tracks.map((t) => t.slotIndex));
        platforms.push(
          {
            id: 'PERON_1',
            kind: 'side',
            slotCenter: minSlot - 0.48,
            widthFactor: 0.42,
            servesTracks: [map.negMainTrack],
          },
          {
            id: 'PERON_2',
            kind: 'side',
            slotCenter: maxSlot + 0.48,
            widthFactor: 0.42,
            servesTracks: [map.posMainTrack],
          }
        );
      } else {
        variant = 'double_small_island_4j';
        platforms.push({
          id: 'PERON_1',
          kind: 'island',
          slotCenter: 0,
          widthFactor: 0.52,
          servesTracks: [map.negMainTrack, map.posMainTrack],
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
        wesels: buildWeselsFromTracks(tracks, true, true),
      };
    }

    // Menengah (5..8 tracks) & Besar (at least 6 additional tracks besides the 2 mainlines => 8..12 tracks!)
    const visualCount =
      station.stationClass === 'besar'
        ? Math.max(8, Math.min(12, logicalPlatformCount))
        : Math.max(5, Math.min(8, logicalPlatformCount));
    const logicalTracks = Math.max(2, Math.min(visualCount, logicalPlatformCount));
    const map = getStationMainlineMapping(logicalTracks, true);

    const tracks: StationTrackSpec[] = [
      {
        trackNo: map.negMainTrack,
        label: toRomanNumeral(map.negMainTrack),
        role: 'mainline',
        slotIndex: -0.5,
        connectsAt: 'both',
      },
      {
        trackNo: map.posMainTrack,
        label: toRomanNumeral(map.posMainTrack),
        role: 'mainline',
        slotIndex: 0.5,
        connectsAt: 'both',
      },
    ];

    const negEntries: Array<{ trackNo?: number; label: string }> = map.negSideTracks.map((tn) => ({
      trackNo: tn,
      label: toRomanNumeral(tn),
    }));
    const posEntries: Array<{ trackNo?: number; label: string }> = map.posSideTracks.map((tn) => ({
      trackNo: tn,
      label: toRomanNumeral(tn),
    }));

    // Rebalance overflow posSideTracks (> 2 more than negSideTracks) so large hubs (8..12J) stay symmetric!
    while (posEntries.length > negEntries.length + 1) {
      const moved = posEntries.pop()!;
      negEntries.push(moved);
    }

    // Pad with extra connected passing loops until visualCount is met (e.g. >= 6 side loops on Besar hubs!)
    const usedNums = new Set<number>([
      ...map.mainlineTracks,
      ...map.negSideTracks,
      ...map.posSideTracks,
    ]);
    let nextLabelNo = 1;
    while (2 + negEntries.length + posEntries.length < visualCount) {
      while (usedNums.has(nextLabelNo)) nextLabelNo++;
      const entry = { label: toRomanNumeral(nextLabelNo) };
      usedNums.add(nextLabelNo);
      nextLabelNo++;
      if (negEntries.length <= posEntries.length) {
        negEntries.push(entry);
      } else {
        posEntries.push(entry);
      }
    }

    negEntries.forEach((entry, idx) => {
      const slot = -0.5 - (idx + 1);
      tracks.push({
        ...entry,
        role: 'passing_loop',
        slotIndex: slot,
        connectsAt: 'both',
        parentSlotIndex: slot + 1,
      });
    });
    posEntries.forEach((entry, idx) => {
      const slot = 0.5 + (idx + 1);
      tracks.push({
        ...entry,
        role: 'passing_loop',
        slotIndex: slot,
        connectsAt: 'both',
        parentSlotIndex: slot - 1,
      });
    });

    tracks.sort((a, b) => a.slotIndex - b.slotIndex);

    const platforms: StationPlatformSpec[] = [];
    const variant: StationLayoutVariantId =
      visualCount >= 8
        ? 'double_hub_8j'
        : visualCount === 6
          ? 'double_hub_6j'
          : visualCount === 5
            ? 'double_hub_5j'
            : 'double_hub_4j';

    for (let i = 0; i + 1 < tracks.length; i += 2) {
      const a = tracks[i];
      const b = tracks[i + 1];
      const served = [a.trackNo, b.trackNo].filter((n): n is number => typeof n === 'number');
      if (served.length > 0) {
        platforms.push({
          id: `PERON_${platforms.length + 1}`,
          kind: 'island',
          slotCenter: (a.slotIndex + b.slotIndex) * 0.5,
          widthFactor: 0.54,
          servesTracks: served,
        });
      }
    }
    if (tracks.length % 2 === 1) {
      const last = tracks[tracks.length - 1];
      if (typeof last.trackNo === 'number') {
        platforms.push({
          id: 'PERON_SIDE',
          kind: 'side',
          slotCenter: last.slotIndex + 0.46,
          widthFactor: 0.40,
          servesTracks: [last.trackNo],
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
      wesels: buildWeselsFromTracks(tracks, true, true),
    };
  }

  // 3. Single-Track Stations (Straight Mainline ALWAYS at 0.0!)
  // Small single-track stations: ALWAYS 1 mainline + 3 side passing loops (= 4 emplasemen tracks!)
  // in either bilateral kiri-kanan (`small_bilateral_4j`) or one-side kiri-kiri (`small_oneside_multi_4j`)!
  if (station.stationClass === 'kecil') {
    const chosenVariant: StationLayoutVariantId =
      override?.variant === 'small_oneside_multi_4j' || override?.variant === 'small_bilateral_4j'
        ? override.variant
        : h % 2 === 0
          ? 'small_bilateral_4j'
          : 'small_oneside_multi_4j';

    if (chosenVariant === 'small_oneside_multi_4j') {
      // Kiri-kiri formation: 1 mainline (0.0) + 3 passing loops on the left side (-1, -2, -3), ALL rejoining at both ends!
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

      // Optional dead-end stabling/parking stub on configured stations
      const stubEnd = override?.includeDeadEndStub;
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

    // Kiri-kanan bilateral formation (`small_bilateral_4j`):
    // 1 straight mainline (0.0) + 3 passing loops across BOTH sides (either 2 left + 1 right OR 1 left + 2 right),
    // ALL rejoining the mainline cleanly via ladder wesels at both ends!
    const twoOnLeft = h % 2 === 0;
    const tracks: StationTrackSpec[] =
      logicalPlatformCount <= 2
        ? twoOnLeft
          ? [
              { label: 'IV', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { label: 'III', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
            ]
          : [
              { label: 'III', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 1, label: 'I', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 2, label: 'II', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: 2.0, connectsAt: 'both', parentSlotIndex: 1.0 },
            ]
        : twoOnLeft
          ? [
              { label: 'IV', role: 'passing_loop', slotIndex: -2.0, connectsAt: 'both', parentSlotIndex: -1.0 },
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
            ]
          : [
              { trackNo: 1, label: 'I', role: 'passing_loop', slotIndex: -1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { trackNo: 2, label: 'II', role: 'mainline', slotIndex: 0.0, connectsAt: 'both' },
              { trackNo: 3, label: 'III', role: 'passing_loop', slotIndex: 1.0, connectsAt: 'both', parentSlotIndex: 0.0 },
              { label: 'IV', role: 'passing_loop', slotIndex: 2.0, connectsAt: 'both', parentSlotIndex: 1.0 },
            ];

    tracks.sort((a, b) => a.slotIndex - b.slotIndex);
    const platforms: StationPlatformSpec[] = [
      {
        id: 'PERON_1',
        kind: 'island',
        slotCenter: logicalPlatformCount <= 2 ? 0.5 : -0.5,
        widthFactor: 0.54,
        servesTracks: [1, 2],
      },
    ];
    return {
      id: `${station.id}_small_bilateral_4j`,
      stationId: station.id,
      variant: 'small_bilateral_4j',
      verification,
      isDoubleTrack: false,
      mainlineCount: 1,
      tracks,
      platforms,
      wesels: buildWeselsFromTracks(tracks, false, false),
    };
  }

  // Single-track Menengah (4..6J) & Besar (at least 6 additional tracks besides the 1 mainline => 7..12J!)
  const visualCount =
    station.stationClass === 'besar'
      ? Math.max(7, Math.min(12, logicalPlatformCount))
      : Math.max(4, Math.min(6, logicalPlatformCount));
  const logicalTracks = Math.max(2, Math.min(visualCount, logicalPlatformCount));
  const map = getStationMainlineMapping(logicalTracks, false);

  const tracks: StationTrackSpec[] = [
    {
      trackNo: map.posMainTrack,
      label: toRomanNumeral(map.posMainTrack),
      role: 'mainline',
      slotIndex: 0.0,
      connectsAt: 'both',
    },
  ];

  const negEntries: Array<{ trackNo?: number; label: string }> = map.negSideTracks.map((tn) => ({
    trackNo: tn,
    label: toRomanNumeral(tn),
  }));
  const posEntries: Array<{ trackNo?: number; label: string }> = map.posSideTracks.map((tn) => ({
    trackNo: tn,
    label: toRomanNumeral(tn),
  }));

  while (posEntries.length > negEntries.length + 1) {
    const moved = posEntries.pop()!;
    negEntries.push(moved);
  }

  const usedNums = new Set<number>([
    ...map.mainlineTracks,
    ...map.negSideTracks,
    ...map.posSideTracks,
  ]);
  let nextLabelNo = 1;
  while (1 + negEntries.length + posEntries.length < visualCount) {
    while (usedNums.has(nextLabelNo)) nextLabelNo++;
    const entry = { label: toRomanNumeral(nextLabelNo) };
    usedNums.add(nextLabelNo);
    nextLabelNo++;
    if (negEntries.length <= posEntries.length) {
      negEntries.push(entry);
    } else {
      posEntries.push(entry);
    }
  }

  negEntries.forEach((entry, idx) => {
    const slot = -(idx + 1);
    tracks.push({
      ...entry,
      role: 'passing_loop',
      slotIndex: slot,
      connectsAt: 'both',
      parentSlotIndex: slot + 1,
    });
  });
  posEntries.forEach((entry, idx) => {
    const slot = idx + 1;
    tracks.push({
      ...entry,
      role: 'passing_loop',
      slotIndex: slot,
      connectsAt: 'both',
      parentSlotIndex: slot - 1,
    });
  });

  tracks.sort((a, b) => a.slotIndex - b.slotIndex);

  const platforms: StationPlatformSpec[] = [];
  for (let i = 0; i + 1 < tracks.length; i += 2) {
    const a = tracks[i];
    const b = tracks[i + 1];
    const served = [a.trackNo, b.trackNo].filter((n): n is number => typeof n === 'number');
    if (served.length > 0) {
      platforms.push({
        id: `PERON_${platforms.length + 1}`,
        kind: 'island',
        slotCenter: (a.slotIndex + b.slotIndex) * 0.5,
        widthFactor: 0.54,
        servesTracks: served,
      });
    }
  }
  if (tracks.length % 2 === 1) {
    const last = tracks[tracks.length - 1];
    if (typeof last.trackNo === 'number') {
      platforms.push({
        id: 'PERON_SIDE',
        kind: 'side',
        slotCenter: last.slotIndex + 0.46,
        widthFactor: 0.40,
        servesTracks: [last.trackNo],
      });
    }
  }

  const variant: StationLayoutVariantId =
    visualCount >= 7 ? 'single_hub_7j' : visualCount >= 5 ? 'single_hub_5j' : 'single_hub_4j';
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
