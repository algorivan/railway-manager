import { Crosshair, Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  getRescueUnitPrice,
  estimateRescueDispatch,
  getEligibleRescueDepotStations,
  getRescueUnitGeoPosition,
} from '../../sim/engine';
import { getSuggestedRescueDepot } from '../../sim/disruption';
import { useGameStore } from '../../store/useGameStore';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import { SearchableSelect } from '../SearchableSelect';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, Trainset } from '../../sim/types';

interface RescueAndIncidentsCardProps {
  game: GameState;
  setNewRescueDepotId: Dispatch<SetStateAction<string>>;
  trains: Trainset[];
  newRescueDepotId: string;
}

/** Kereta penolong, hambatan jalur, dan insiden. */
export function RescueAndIncidentsCard({
  game,
  setNewRescueDepotId,
  trains,
  newRescueDepotId,
}: RescueAndIncidentsCardProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
  const buyRescueUnit = useGameStore((s) => s.buyRescueUnit);
  const relocateRescueUnit = useGameStore((s) => s.relocateRescueUnit);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const payAccidentCompensation = useGameStore((s) => s.payAccidentCompensation);
  const brokenTrains = trains.filter((t) => t.status === 'breakdown');
  const activeHazards = Object.values(game.trackHazards ?? {}).filter((h) => !h.resolved);
  const unpaidAccidents = (game.accidentIncidents ?? []).filter((a) => !a.compensationPaid);
  const rescueUnits = Object.values(game.rescueUnits ?? {});
  const eligibleRescueDepots = getEligibleRescueDepotStations(game);
  const selectedRescueDepotId =
    newRescueDepotId && eligibleRescueDepots.some((s) => s.id === newRescueDepotId)
      ? newRescueDepotId
      : (getSuggestedRescueDepot(game) ?? eligibleRescueDepots[0]?.id ?? '');
  const unitPrice = getRescueUnitPrice(game, selectedRescueDepotId);

  return (
    <div className="game-card">
      <div className="u-row u-between u-gap-8">
        <div className="u-row u-gap-6 u-fs-12 u-fw-800">
          <span>KERETA PENOLONG (NR · {rescueUnits.length})</span>
          <InfoGuideButton topic="rescue" />
        </div>
        <span className="mono u-fs-10 u-c-muted">{eligibleRescueDepots.length} Depo Besar</span>
      </div>

      {unpaidAccidents.length > 0 && (
        <div className="u-grid u-gap-5">
          {unpaidAccidents.map((inc) => {
            const seg = game.segments[inc.segmentId];
            const stA = seg ? game.stations[seg.fromId] : undefined;
            const stB = seg ? game.stations[seg.toId] : undefined;
            const midLat = stA && stB ? (stA.lat + stB.lat) / 2 : null;
            const midLng = stA && stB ? (stA.lng + stB.lng) / 2 : null;
            const kindLabel =
              inc.kind === 'collision'
                ? 'Tabrakan KA'
                : inc.kind === 'derailment'
                  ? 'Anjlokan KA'
                  : 'Insiden JPL';
            return (
              <div
                className="u-row u-between u-gap-8 u-p-6-8 u-bg-vermilion-soft u-r-8"
                key={inc.id}
                style={{ border: '1px solid var(--vermilion)' }}
              >
                <div className="u-min-w-0">
                  <strong className="u-fs-11 u-c-vermilion">
                    {kindLabel} · {inc.trainName} ({inc.totalCasualties} Korban)
                  </strong>
                  <div className="mono u-fs-9-5 u-c-ink">
                    Santunan: <PriceTag amount={inc.compensationAmount} size="xs" />
                  </div>
                </div>
                <div className="u-flex u-gap-4 u-shrink-0">
                  {midLat !== null && midLng !== null && (
                    <button
                      type="button"
                      className="game-btn u-p-4-7 u-fs-10"
                      onClick={() => {
                        focusMapLocation(midLat, midLng, 2.6);
                        setActivePanel(null);
                      }}
                    >
                      Peta
                    </button>
                  )}
                  <button
                    type="button"
                    className="game-btn danger u-p-4-8 u-fs-10"
                    disabled={game.cash < inc.compensationAmount}
                    onClick={() => payAccidentCompensation(inc.id)}
                  >
                    Bayar Santunan
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeHazards.length > 0 && (
        <div className="u-grid u-gap-5">
          {activeHazards.map((hz) => (
            <div
              className="u-row u-between u-gap-8 u-p-6-8 u-r-8 u-bg-vermilion-soft"
              key={hz.id}
              style={{ border: '1px solid var(--vermilion)' }}
            >
              <div className="u-fs-10-5">
                <strong className="u-c-vermilion">{hz.title}</strong>
                <div className="mono u-fs-9-5 u-c-ink">
                  Sisa {Math.max(1, Math.ceil(hz.remainingWorkSimSec / 3600))}j ·{' '}
                  {hz.assignedRescueIds.length} NR
                </div>
              </div>
              {!hz.autoClearAtSimSec && (
                <button
                  type="button"
                  data-guide={hz.assignedRescueIds.length === 0 ? 'rescue-send' : undefined}
                  className="game-btn primary u-p-4-8 u-fs-10 u-shrink-0"
                  onClick={() => dispatchRescueToHazard(hz.id)}
                >
                  + Kirim NR
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {brokenTrains.length > 0 && (
        <div className="u-grid u-gap-5">
          {brokenTrains.map((bt) => {
            const est = estimateRescueDispatch(game, bt.id);
            const assignedRu = bt.assignedRescueUnitId ? game.rescueUnits?.[bt.assignedRescueUnitId] : null;
            return (
              <div
                className="u-row u-between u-gap-8 u-p-6-8 u-bg-vermilion-soft u-r-8"
                key={bt.id}
                style={{ border: '1px solid var(--vermilion)' }}
              >
                <div className="u-min-w-0">
                  <strong className="u-fs-11 u-c-vermilion">
                    {bt.name} MOGOK ({Math.round(bt.delayMin ?? 0)} mnt)
                  </strong>
                  <div className="mono u-fs-9-5 u-c-ink">
                    {assignedRu
                      ? `${assignedRu.code}: ${assignedRu.status === 'recovering' ? 'Evakuasi' : 'Menuju lokasi'}`
                      : est
                        ? `Terdekat: ${est.rescueUnit.code} · ${Math.round(est.distanceKm)} km · ~${est.etaMin}m`
                        : 'Tidak ada NR siaga'}
                  </div>
                </div>
                {!assignedRu && est && (
                  <button
                    type="button"
                    className="game-btn primary u-p-4-8 u-fs-10 u-shrink-0"
                    disabled={game.cash < est.dispatchFee}
                    onClick={() => dispatchRescueUnit(bt.id)}
                  >
                    Kirim {est.rescueUnit.code} <PriceTag amount={est.dispatchFee} size="xs" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="u-grid u-gap-5">
        {rescueUnits.map((ru) => {
          const homeSt = game.stations[ru.homeDepotStationId];
          const curSt = game.stations[ru.currentStationId];
          const statusLabel =
            ru.status === 'standby'
              ? 'SIAGA'
              : ru.status === 'en_route'
                ? 'MENUJU'
                : ru.status === 'recovering'
                  ? 'EVAKUASI'
                  : 'KEMBALI';
          return (
            <div
              className="u-row u-between u-gap-8 u-p-6-8 u-bg-paper u-r-8"
              key={ru.id}
              style={{ border: '1px solid var(--rule-soft)' }}
            >
              <div className="u-min-w-0">
                <div className="u-row u-gap-6 u-fs-11">
                  <strong className="mono">{ru.code}</strong>
                  <span
                    className="mono u-fs-9 u-fw-800 u-r-4"
                    style={{
                      padding: '1px 5px',
                      background: ru.status === 'standby' ? 'rgba(15,118,110,0.12)' : 'var(--amber-soft)',
                      color: ru.status === 'standby' ? '#0f766e' : 'var(--amber)',
                    }}
                  >
                    {statusLabel}
                  </span>
                </div>
                <div className="mono u-fs-9-5 u-c-muted">
                  Depo {homeSt?.code ?? ru.homeDepotStationId}
                  {ru.status !== 'standby' ? ` · ${curSt?.code ?? ru.currentStationId}` : ''}
                  {ru.rescuesCompleted > 0 ? ` · ${ru.rescuesCompleted}×` : ''}
                </div>
              </div>
              <div className="u-row u-gap-5 u-shrink-0">
                <button
                  type="button"
                  className="game-btn u-p-4-7 u-fs-9-5"
                  title={`Lihat rangkaian & detail ${ru.name} di peta`}
                  onClick={() => {
                    sfx.horn();
                    const geo = getRescueUnitGeoPosition(game, ru);
                    setActivePanel(null);
                    focusMapLocation(geo.lat, geo.lng, 2.2);
                    setSelectedTrainId(ru.id);
                    setFollowTrainId(ru.id);
                  }}
                >
                  <Crosshair size={11} /> Lihat
                </button>
                {ru.status === 'standby' && eligibleRescueDepots.length > 1 && (
                  <SearchableSelect
                    style={{ minWidth: 126, maxWidth: 152 }}
                    value={ru.homeDepotStationId}
                    searchPlaceholder="Cari depo..."
                    options={eligibleRescueDepots.map((st) => ({
                      value: st.id,
                      label: `Depo ${st.code}`,
                      sublabel: st.name,
                    }))}
                    onChange={(val) => relocateRescueUnit(ru.id, val)}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {eligibleRescueDepots.length > 0 && (
        <div className="u-row u-gap-6" style={{ paddingTop: 4 }}>
          <SearchableSelect
            style={{ flex: 1, minWidth: 0 }}
            value={selectedRescueDepotId}
            searchPlaceholder="Pilih depo penempatan..."
            options={eligibleRescueDepots.map((st) => ({
              value: st.id,
              label: `Depo ${st.code}`,
              sublabel: st.name,
            }))}
            onChange={(val) => setNewRescueDepotId(val)}
          />
          <button
            type="button"
            className="game-btn primary u-shrink-0 u-fs-10-5 u-p-6-9"
            data-guide="rescue-buy"
            disabled={!selectedRescueDepotId || game.cash < unitPrice}
            onClick={() => buyRescueUnit(selectedRescueDepotId)}
          >
            <Plus size={11} /> Beli NR <PriceTag amount={unitPrice} size="xs" />
          </button>
        </div>
      )}
    </div>
  );
}
