import type { CustomLivery, LiveryStyle, TrainStatus } from '../sim/types';

export type Station3DLoadStage =
  | 'engine'
  | 'rolling_stock'
  | 'station_env'
  | 'live_sync'
  | 'ready';

export interface Station3DLoadProgress {
  stage: Station3DLoadStage;
  percent: number;
  label: string;
  detail: string;
}

export type Scene3DMode = 'station' | 'depo' | 'balai_yasa';

export type CameraPresetId = 'overview' | 'platform' | 'signal' | 'aerial' | 'follow';

export type CameraMoveControl =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'zoom_in'
  | 'zoom_out'
  | 'rotate_left'
  | 'rotate_right';

export type StationTrainPhase =
  | 'stopped'
  | 'approaching'
  | 'passing'
  | 'departing'
  | 'depot'
  | 'preview';

export interface StationLiveTrainTrackState {
  trainsetId: string;
  code: string;
  name: string;
  routeName: string;
  livery: LiveryStyle;
  locoSpecId: string;
  secondaryLocoSpecId?: string | null;
  carriageSpecIds: string[];
  /** Livery drawn by the player, per carriage; missing when the trainset has none */
  carriagePaints?: Array<CustomLivery | null>;
  /** Livery drawn by the player for the whole trainset, worn by its locomotives and KRL cabs */
  trainPaint?: CustomLivery | null;
  status: TrainStatus;
  /** 1-based platform track index (1..platformCount), 0 for Depo/Balai Yasa siding, or -1 for Freight Terminal siding */
  trackIndex: number;
  isDepotSiding: boolean;
  isFreightSiding?: boolean;
  phase: StationTrainPhase;
  /** Longitudinal center position along the station track axis in meters (0 = platform center) */
  positionZ: number;
  /** +1 = heading toward +Z, -1 = heading toward -Z */
  directionSign: 1 | -1;
  speedKmh: number;
  /** Unsigned real-world distance from station center in meters */
  distanceM: number;
  /** True if scheduled to stop at this station; false if non-stop pass-through (langsung) */
  isStopping: boolean;
  /** Optional status subtitle for HUD */
  statusLabel: string;
}

export interface TrackLayoutSlot {
  trackIndex: number;
  x: number;
  isDepotSiding: boolean;
  isFreightSiding?: boolean;
  /** Side of the platform on the X axis; missing when no platform serves the track */
  platformSide?: -1 | 1;
  /** Height of the track bed above the ground in meters; missing for ground level */
  elevationY?: number;
}
