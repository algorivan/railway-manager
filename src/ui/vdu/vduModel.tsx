import type { CustomEmplasemenTrackSpec, CustomEmplasemenWeselSpec } from '../../sim/mapOverrides';
import type { TrainServiceCategory } from '../../sim/types';
import {
  VduRoleBalaiYasaIllus,
  VduRoleDeadEndIllus,
  VduRoleDepotIllus,
  VduRoleFreightIllus,
  VduRoleLoopIllus,
  VduRoleStablingIllus,
  VduRoleMainlineIllus,
} from '../TrackEditorIllustrations';

export const VDU_HALF_SPAN_X = 430;

export const VDU_SLOT_PITCH_Y = 74;

export const VDU_VIEW_W = 1140;

export const VDU_VIEW_H = 620;

export type VduUnifiedTool =
  'select' | 'place_track' | 'place_platform' | 'place_wesel' | 'place_signal' | 'delete';

export const SERVICE_META: Array<{ id: TrainServiceCategory; label: string; short: string }> = [
  { id: 'intercity', label: 'KA Jarak Jauh', short: 'KAJJ' },
  { id: 'commuter', label: 'KRL Commuter', short: 'KRL' },
  { id: 'freight', label: 'KA Barang', short: 'BRG' },
];

export const TRACK_ROLE_META: Array<{
  id: CustomEmplasemenTrackSpec['role'];
  short: string;
  renderIllus: () => React.ReactNode;
}> = [
  { id: 'mainline', short: 'Utama', renderIllus: () => <VduRoleMainlineIllus size={28} /> },
  { id: 'passing_loop', short: 'Loop', renderIllus: () => <VduRoleLoopIllus size={28} /> },
  { id: 'stabling_siding', short: 'Stabling', renderIllus: () => <VduRoleStablingIllus size={28} /> },
  { id: 'dead_end', short: 'Buntu', renderIllus: () => <VduRoleDeadEndIllus size={28} /> },
  { id: 'depot_siding', short: 'Depo', renderIllus: () => <VduRoleDepotIllus size={28} /> },
  { id: 'freight_siding', short: 'Kargo', renderIllus: () => <VduRoleFreightIllus size={28} /> },
  { id: 'balai_yasa_siding', short: 'Balai Yasa', renderIllus: () => <VduRoleBalaiYasaIllus size={28} /> },
];

export const TRACK_LENGTH_PRESETS: Array<{ factor: number; label: string }> = [
  { factor: 0.55, label: '55%' },
  { factor: 0.75, label: '75%' },
  { factor: 1.0, label: '100%' },
  { factor: 1.25, label: '125%' },
];

export const PLATFORM_LENGTH_PRESETS: Array<{ factor: number; label: string }> = [
  { factor: 0.6, label: '60%' },
  { factor: 0.9, label: '90%' },
  { factor: 1.15, label: '115%' },
];

export const PLATFORM_WIDTH_PRESETS: Array<{ factor: number; label: string }> = [
  { factor: 0.36, label: 'Ramping' },
  { factor: 0.54, label: 'Standar' },
  { factor: 0.78, label: 'Lebar' },
];

export const WESEL_KIND_META: Array<{ id: CustomEmplasemenWeselSpec['kind']; short: string }> = [
  { id: 'turnout', short: 'Belok' },
  { id: 'scissor_upper', short: 'Inggris A' },
  { id: 'scissor_lower', short: 'Inggris B' },
  { id: 'depot_lead', short: 'Depo' },
  { id: 'freight_lead', short: 'Kargo' },
  { id: 'balai_yasa_lead', short: 'Balai Yasa' },
];

export interface VduSnapPoint {
  slot: number;
  alongRatio: number;
  snappedTo: 'endpoint' | 'track' | 'grid';
  trackLabel?: string;
  trackNo?: number;
  endHint?: 'left' | 'right';
}

export type VduDragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
  | { kind: 'wesel_endpoint'; index: number; endPart: 'from' | 'to' }
  | { kind: 'track_move'; index: number }
  | { kind: 'track_resize'; index: number; edge: 'left' | 'right' }
  | { kind: 'platform_move'; index: number }
  | { kind: 'platform_resize'; index: number; edge: 'left' | 'right' }
  | { kind: 'signal'; index: number };

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function toRomanShort(n: number): string {
  const map: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(1, Math.floor(n));
  let out = '';
  for (const [val, sym] of map) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}
