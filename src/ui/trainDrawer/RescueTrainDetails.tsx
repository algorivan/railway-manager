import { useMemo, useState } from 'react';
import { ArrowRight, Eye, Pencil, ShieldAlert, TrainFront, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { getRescueUnitConsist, rescueUnitToDisplayTrainset } from '../../sim/engine';
import { LOCO_CATALOG } from '../../sim/javaData';
import type { GameState, RescueUnit, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { ConsistCarousel } from './ConsistCarousel';
import type { TrainsetEditDraft } from './TrainsetEditor';
import { TrainGauge } from './TrainGauge';
import { RescueConsistEditor } from './RescueConsistEditor';
import { RescueOperations } from './RescueOperations';

export function RescueTrainDetails({ game, rescueUnit }: { game: GameState; rescueUnit: RescueUnit }) {
  const isFollowing = useGameStore((s) => s.followTrainId === rescueUnit.id);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);

  const consist = useMemo(() => getRescueUnitConsist(rescueUnit), [rescueUnit]);
  const displayTrain = useMemo(() => rescueUnitToDisplayTrainset(game, rescueUnit), [game, rescueUnit]);

  const [editDraft, setEditDraft] = useState<TrainsetEditDraft | null>(null);
  const showEditor = editDraft !== null;

  const previewTrain: Trainset = editDraft
    ? {
        ...displayTrain,
        name: editDraft.name.trim() || rescueUnit.name,
        livery: editDraft.livery,
        locoSpecId: editDraft.locoSpecId,
        carriageSpecIds: editDraft.carriageSpecIds,
      }
    : displayTrain;

  const homeDepot = game.stations[rescueUnit.homeDepotStationId];
  const currentSt = game.stations[rescueUnit.currentStationId];
  const targetTrain = rescueUnit.targetTrainsetId ? game.trainsets[rescueUnit.targetTrainsetId] : undefined;
  const targetHazard = rescueUnit.targetHazardId ? game.trackHazards?.[rescueUnit.targetHazardId] : undefined;
  const destStationId =
    rescueUnit.pathStationIds[rescueUnit.pathStationIds.length - 1] ?? rescueUnit.homeDepotStationId;
  const destStation = game.stations[destStationId];
  const originStationId = rescueUnit.pathStationIds[0] ?? rescueUnit.homeDepotStationId;
  const originStation = game.stations[originStationId];

  const statusMeta =
    rescueUnit.status === 'en_route'
      ? { label: 'MENUJU LOKASI · PRIORITAS #1', tone: 'alert' as const }
      : rescueUnit.status === 'recovering'
        ? { label: 'SEDANG EVAKUASI', tone: 'alert' as const }
        : rescueUnit.status === 'returning'
          ? { label: 'KEMBALI KE DEPO', tone: 'active' as const }
          : { label: 'SIAGA DI DEPO', tone: 'ready' as const };

  const missionProgressPct =
    rescueUnit.status === 'en_route' || rescueUnit.status === 'returning'
      ? Math.round(
          ((rescueUnit.currentPathIndex + rescueUnit.segmentProgress) /
            Math.max(1, rescueUnit.pathSegmentIds.length)) *
            100,
        )
      : rescueUnit.status === 'recovering'
        ? 100
        : 0;

  const toggleEditor = () => {
    sfx.click();
    if (showEditor) {
      setEditDraft(null);
    } else {
      setEditDraft({
        name: rescueUnit.name,
        livery: consist.livery,
        locoSpecId: consist.locoSpecId,
        carriageSpecIds: [...consist.carriageSpecIds],
      });
    }
  };

  const moveDraftCarriage = (idx: number, delta: -1 | 1) => {
    if (!editDraft) return;
    const target = idx + delta;
    if (target < 0 || target >= editDraft.carriageSpecIds.length) return;
    sfx.click();
    const next = [...editDraft.carriageSpecIds];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setEditDraft({ ...editDraft, carriageSpecIds: next });
  };

  const removeDraftCarriage = (idx: number) => {
    if (!editDraft || editDraft.carriageSpecIds.length <= 1) return;
    sfx.click();
    setEditDraft({
      ...editDraft,
      carriageSpecIds: editDraft.carriageSpecIds.filter((_, i) => i !== idx),
    });
  };

  const locoSpec = LOCO_CATALOG[consist.locoSpecId] ?? LOCO_CATALOG.CC201;

  return (
    <aside
      className={`train-side-drawer tsd-rescue-drawer${showEditor ? ' is-editing' : ''}`}
      aria-label={`Detail kereta penolong ${rescueUnit.name}`}
    >
      <section className="tsd-identity" aria-label="Identitas kereta penolong">
        <div className="tsd-identity-top">
          <div className="tsd-identity-name">
            <span className="tsd-rescue-pill mono" data-tone={statusMeta.tone}>
              <ShieldAlert size={11} /> {statusMeta.label}
            </span>
            <h2>{previewTrain.name}</h2>
            <p className="mono">
              {rescueUnit.code} · Depo {homeDepot?.code ?? rescueUnit.homeDepotStationId}
              {currentSt && rescueUnit.status !== 'standby' ? ` · Posisi ${currentSt.code}` : ''}
            </p>
          </div>
          <div className="tsd-actions">
            <button
              className={`game-btn${isFollowing ? ' primary' : ''}`}
              type="button"
              aria-label="Ikuti kereta penolong"
              aria-pressed={isFollowing}
              title={isFollowing ? 'Lepas ikuti kereta' : 'Ikuti di peta'}
              onClick={() => {
                sfx.click();
                setFollowTrainId(isFollowing ? null : rescueUnit.id);
              }}
            >
              <Eye size={14} />
            </button>
            <button
              className={`game-btn${showEditor ? ' primary' : ''}`}
              type="button"
              aria-label="Edit rangkaian penolong"
              title="Ubah nama, lokomotif & sarana penolong"
              aria-expanded={showEditor}
              onClick={toggleEditor}
            >
              <Pencil size={13} />
            </button>
            <button
              className="panel-close light-bg"
              type="button"
              aria-label="Tutup detail kereta penolong"
              onClick={() => {
                sfx.click();
                setSelectedTrainId(null);
              }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <ConsistCarousel
          train={previewTrain}
          editMode={showEditor}
          onMoveCarriage={moveDraftCarriage}
          onRemoveCarriage={removeDraftCarriage}
        />

        {showEditor && editDraft && (
          <RescueConsistEditor editDraft={editDraft} setEditDraft={setEditDraft} rescueUnit={rescueUnit} />
        )}
      </section>

      {rescueUnit.status !== 'standby' && (
        <section className="tsd-endpoints" aria-label="Rute misi evakuasi">
          <div>
            <strong className="mono">{originStation?.code ?? rescueUnit.homeDepotStationId}</strong>
            <span>{originStation?.name ?? 'Depo Induk'}</span>
          </div>
          <div className="tsd-route-bridge" aria-hidden="true">
            <span className="tsd-route-dots">
              <ArrowRight size={14} />
            </span>
            <span className="tsd-route-duration mono">{missionProgressPct}%</span>
          </div>
          <div>
            <strong className="mono">{destStation?.code ?? rescueUnit.currentStationId}</strong>
            <span>{destStation?.name ?? 'Lokasi Insiden'}</span>
          </div>
        </section>
      )}

      <section className="tsd-journey" aria-label="Telemetri rangkaian penolong">
        <div className="tsd-gauges">
          <TrainGauge
            label="Kecepatan"
            value={Math.round(consist.currentSpeedKmh)}
            max={Math.max(80, rescueUnit.speedKmh)}
            unit="km/j"
          />
          <TrainGauge
            label="Kondisi"
            value={Math.round(consist.condition)}
            max={100}
            unit="%"
            warning={consist.condition < 65}
          />
        </div>

        <dl className="tsd-rescue-specs">
          <div>
            <dt>Lokomotif</dt>
            <dd className="mono">{locoSpec.code}</dd>
          </div>
          <div>
            <dt>Formasi</dt>
            <dd className="mono">1 Loko + {consist.carriageSpecIds.length} Sarana</dd>
          </div>
          <div>
            <dt>Panjang</dt>
            <dd className="mono">{consist.totalLengthM} m</dd>
          </div>
          <div>
            <dt>Evakuasi</dt>
            <dd className="mono">
              {rescueUnit.rescuesCompleted}× · {Math.round(consist.totalKm)} km
            </dd>
          </div>
        </dl>

        {rescueUnit.status === 'recovering' && (
          <div className="tsd-rescue-mission-box">
            <div className="tsd-rescue-mission-head">
              <strong>Evakuasi di Lokasi Berlangsung</strong>
              <span className="mono">Sisa ~{Math.max(1, Math.ceil(rescueUnit.timerSimSec / 60))} mnt</span>
            </div>
            {targetTrain && (
              <button
                type="button"
                className="game-btn"
                onClick={() => {
                  sfx.click();
                  setSelectedTrainId(targetTrain.id);
                  setFollowTrainId(targetTrain.id);
                }}
              >
                <TrainFront size={12} /> Lihat Target: {targetTrain.name}
              </button>
            )}
            {targetHazard && (
              <span className="mono u-fs-10 u-c-muted">Normalisasi jalur: {targetHazard.title}</span>
            )}
          </div>
        )}

        {(rescueUnit.status === 'en_route' || rescueUnit.status === 'returning') && (
          <div className="tsd-rescue-mission-box">
            <div className="tsd-rescue-mission-head">
              <strong>
                {rescueUnit.status === 'en_route'
                  ? 'Prioritas #1 Menuju Insiden'
                  : `Kembali ke Depo ${homeDepot?.code ?? rescueUnit.homeDepotStationId}`}
              </strong>
              <span className="mono">{missionProgressPct}%</span>
            </div>
            <div className="meter-track" style={{ height: 6 }}>
              <div
                className="meter-fill u-bg-amber-strong"
                style={{ width: `${Math.max(4, missionProgressPct)}%` }}
              />
            </div>
            {targetTrain && rescueUnit.status === 'en_route' && (
              <button
                type="button"
                className="game-btn"
                onClick={() => {
                  sfx.click();
                  setSelectedTrainId(targetTrain.id);
                  setFollowTrainId(targetTrain.id);
                }}
              >
                <TrainFront size={12} /> Target BLB: {targetTrain.name}
              </button>
            )}
          </div>
        )}
      </section>

      <RescueOperations game={game} rescueUnit={rescueUnit} homeDepot={homeDepot} />
    </aside>
  );
}
