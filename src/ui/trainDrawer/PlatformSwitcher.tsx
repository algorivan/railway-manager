import { isElectricEmuTrain } from '../../sim/economy';
import { isFreightTrainset } from '../../sim/freight';
import {
  getStationPlatformCount,
  getStationPlatformOccupancy,
  stationSupportsDepotStabling,
  stationUsesRemoteDepot,
} from '../../sim/engine';
import { getStationStablingTracks, getTracksOffLimits } from '../../sim/stationTrackRoles';
import type { GameState, Station, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';

interface PlatformSwitcherProps {
  game: GameState;
  train: Trainset;
  isMidTrackQueued: boolean;
  controlSt: Station;
}

/** Posisi kereta di stasiun dan pindah jalur. */
export function PlatformSwitcher({ game, train, isMidTrackQueued, controlSt }: PlatformSwitcherProps) {
  const switchTrainPlatformTrack = useGameStore((s) => s.switchTrainPlatformTrack);
  const shuntTrainBetweenDepotAndPlatform = useGameStore((s) => s.shuntTrainBetweenDepotAndPlatform);
  const trainIsKrl = isElectricEmuTrain(train);
  const canQuickDepot =
    Boolean(controlSt) &&
    train.stablingLocation !== 'depot' &&
    train.status !== 'running' &&
    train.status !== 'maintenance' &&
    (train.status !== 'breakdown' || Boolean(train.blbAtStation)) &&
    (trainIsKrl || stationSupportsDepotStabling(controlSt, false) || stationUsesRemoteDepot(controlSt.id));
  const platCount = getStationPlatformCount(controlSt);
  const occ = getStationPlatformOccupancy(game.trainsets, controlSt.id, train.id);
  const stablingTracks = getStationStablingTracks(controlSt.id);
  const isIdle =
    train.status === 'parked' || train.status === 'waiting_schedule' || train.status === 'turnaround';
  const closedTracks = isIdle ? null : getTracksOffLimits(controlSt.id, !isFreightTrainset(train));
  const inDepot = train.stablingLocation === 'depot' && !isMidTrackQueued;
  const inBalaiYasa = train.stablingLocation === 'balai_yasa' && !isMidTrackQueued;
  const locKind = inBalaiYasa ? 'balai_yasa' : inDepot ? 'depot' : 'platform';
  const locLabel = isMidTrackQueued
    ? `ANTRE MASUK ${controlSt.code}`
    : inBalaiYasa
      ? 'BALAI YASA'
      : inDepot
        ? 'DEPO SINGGAH'
        : train.stagingStationId && train.stagingStationId !== train.lastStationId
          ? `SIAP J${train.assignedPlatformTrack ?? 1} → ${game.stations[train.lastStationId]?.code ?? train.lastStationId}`
          : stablingTracks.includes(train.assignedPlatformTrack ?? 0)
            ? `STABLING J${train.assignedPlatformTrack}`
            : `PERON J${train.assignedPlatformTrack ?? 1}`;
  return (
    <div className="tsd-position-card" aria-label="Posisi stasiun dan peron">
      <div className="tsd-pos-head">
        <span className="tsd-pos-square mono" data-kind={locKind}>
          {controlSt.code}
        </span>
        <div className="tsd-pos-meta">
          <strong>{controlSt.name}</strong>
          <span className="tsd-pos-badge mono" data-kind={locKind}>
            {locLabel}
          </span>
        </div>
      </div>
      <div className="tsd-pos-tracks">
        <span className="tsd-pos-tracks-label">{isMidTrackQueued ? 'Tarik ke Jalur' : 'Pindah Jalur'}</span>
        <div className="tsd-track-grid">
          {Array.from({ length: platCount }, (_, i) => i + 1).map((tNo) => {
            const busy = occ.has(tNo);
            const isStabling = stablingTracks.includes(tNo);
            const isClosed = closedTracks?.has(tNo) ?? false;
            let tileTitle = `Pindahkan rangkaian ke Jalur ${tNo}`;
            if (busy) tileTitle = `Jalur ${tNo} terisi`;
            else if (isClosed) tileTitle = `Jalur ${tNo} tidak punya peron untuk naik turun penumpang`;
            else if (isStabling) tileTitle = `Simpan rangkaian di jalur stabling ${tNo}`;
            else if (isMidTrackQueued) tileTitle = `Tarik rangkaian masuk ke Jalur ${tNo} ${controlSt.code}`;
            const isCurrent =
              !isMidTrackQueued && !inDepot && !inBalaiYasa && train.assignedPlatformTrack === tNo;
            return (
              <button
                key={tNo}
                type="button"
                className={`tsd-track-tile mono${isCurrent ? ' active' : ''}`}
                disabled={busy || isCurrent || isClosed}
                title={tileTitle}
                onClick={() => switchTrainPlatformTrack(train.id, tNo)}
              >
                J{tNo}
              </button>
            );
          })}
          {canQuickDepot && (
            <button
              type="button"
              className="tsd-track-tile mono is-depot"
              title="Langsir darurat ke Depo agar jalur utama kosong"
              onClick={() => shuntTrainBetweenDepotAndPlatform(train.id, 'depot')}
            >
              Depo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
