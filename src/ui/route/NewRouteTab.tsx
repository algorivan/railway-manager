import { type SetStateAction, type Dispatch, useMemo } from 'react';
import { Lock, Map, Plus, TrainFront, Zap } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  getMarketRecommendedFares,
  getRecommendedCommuterFares,
  isRouteFullyElectrified,
} from '../../sim/economy';
import { FREIGHT_COMMODITY_CATALOG, getFreightMarketBenchmarkRate } from '../../sim/freight';
import { isExpansionUnlocked } from '../../sim/researchTree';
import { evaluateCandidateRouteEfficiency, findPathViaStation, getDefaultRouteStops } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { FreightRouteBuilderSection } from '../FreightRouteSection';
import { RoutePreviewMap } from '../RoutePreviewMap';
import { StationSearchSelect } from '../StationSearchSelect';
import type { GameState, Station } from '../../sim/types';
import type { NewRouteState, ScheduleDraftState, RouteDetailState } from './routePanelState';
import { RouteCandidateSummary } from './RouteCandidateSummary';
import { RouteDemandSection } from './RouteDemandSection';

interface NewRouteTabProps {
  game: GameState;
  newRoute: NewRouteState;
  schedule: ScheduleDraftState;
  tab: 'routes' | 'timetable' | 'new' | 'network';
  detail: RouteDetailState;
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  unlockedStations: Station[];
}

/** Tab Relasi Baru: memilih stasiun, layanan, dan melihat perkiraan penumpang. */
export function NewRouteTab({
  game,
  newRoute,
  schedule,
  tab,
  detail,
  setTab,
  unlockedStations,
}: NewRouteTabProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const createRoute = useGameStore((s) => s.createRoute);
  const routeDraftAssignTrainId = useGameStore((s) => s.routeDraftAssignTrainId);
  const routeDraftIdleTrainId = useGameStore((s) => s.routeDraftIdleTrainId);
  const clearRouteDraftFromId = useGameStore((s) => s.clearRouteDraftFromId);
  const selectableEndpointStations = useMemo(
    () => unlockedStations.filter((s) => !s.isDepotOnly),
    [unlockedStations],
  );
  const effectiveFrom = newRoute.fromId || selectableEndpointStations[0]?.id || unlockedStations[0]?.id || '';
  const effectiveTo =
    newRoute.toId ||
    selectableEndpointStations[selectableEndpointStations.length - 1]?.id ||
    unlockedStations[unlockedStations.length - 1]?.id ||
    '';
  const effectiveVia =
    newRoute.viaId && newRoute.viaId !== effectiveFrom && newRoute.viaId !== effectiveTo
      ? newRoute.viaId
      : undefined;
  // Lazy-gate pathfinding & corridor efficiency strictly to the "Tambah Relasi" tab
  // Supports both shortest non-looping point-to-point AND Round-Trip / Circular Loop (`from === to` with `via`)!
  const isCandidateRoundTrip = Boolean(effectiveFrom && effectiveTo && effectiveFrom === effectiveTo);
  const candidatePath = useMemo(() => {
    if (!game || tab !== 'new') return null;
    if (!effectiveFrom || !effectiveTo) return null;
    if (effectiveFrom === effectiveTo && !effectiveVia) return null;
    return findPathViaStation(game, effectiveFrom, effectiveVia, effectiveTo, newRoute.newRouteServiceType);
  }, [
    game?.segments,
    game?.stations,
    tab,
    effectiveFrom,
    effectiveVia,
    effectiveTo,
    newRoute.newRouteServiceType,
  ]);
  const candidateStops = useMemo(
    () => (game && candidatePath ? getDefaultRouteStops(game, candidatePath.stationIds) : []),
    [game?.stations, candidatePath],
  );
  const candidateEfficiency = useMemo(
    () =>
      game && tab === 'new' && candidatePath
        ? evaluateCandidateRouteEfficiency(game, candidatePath, newRoute.newRouteServiceType, candidateStops)
        : null,
    [game, tab, candidatePath, newRoute.newRouteServiceType, candidateStops],
  );
  const freightExpansionUnlocked = isExpansionUnlocked(game, 'freight');
  const handleCreateRoute = () => {
    if (!candidatePath) return;
    const isCommuter = newRoute.newRouteServiceType === 'commuter';
    if (isCommuter && !isRouteFullyElectrified(game, candidatePath.segmentIds)) return;
    const idleTrainId = routeDraftIdleTrainId ?? undefined;
    const isFreight = newRoute.newRouteServiceType === 'freight';
    const createdId = createRoute({
      name:
        newRoute.routeName.trim() ||
        (isFreight
          ? `KA Kargo ${FREIGHT_COMMODITY_CATALOG[newRoute.freightCommodityId].shortName} ${game.stations[effectiveFrom]?.code ?? effectiveFrom}-${game.stations[effectiveTo]?.code ?? effectiveTo}`
          : newRoute.routeName),
      fromId: effectiveFrom,
      toId: effectiveTo,
      viaId: effectiveVia,
      fares: isCommuter
        ? getRecommendedCommuterFares(candidatePath.distanceKm)
        : getMarketRecommendedFares(game, candidatePath.stationIds, {
            segmentIds: candidatePath.segmentIds,
            distanceKm: candidatePath.distanceKm,
          }),
      idleTrainId,
      serviceType: newRoute.newRouteServiceType,
      commodityId: isFreight ? newRoute.freightCommodityId : undefined,
      freightTariffPerTonKm: isFreight ? newRoute.freightRatePerTonKm : undefined,
      freightContractId: isFreight && newRoute.linkedContractId ? newRoute.linkedContractId : null,
    });
    if (!createdId) return;
    newRoute.setRouteName('');
    newRoute.setViaId('');
    newRoute.setLinkedContractId('');
    clearRouteDraftFromId();
    schedule.setDraftSched(null);
    schedule.setDraftStops(null);
    schedule.setSelectedScheduleRouteId(createdId);
    detail.setAssignmentTarget(
      routeDraftAssignTrainId ? { routeId: createdId, trainId: routeDraftAssignTrainId } : null,
    );
    detail.setIdleTargetForRoute(idleTrainId ? { routeId: createdId, trainId: idleTrainId } : null);
    setTab('timetable');
  };

  return (
    <div className="route-builder-layout">
      <section className="game-card route-builder-scheme">
        <div className="ops-section-heading">
          <h2>Rancang Skema Relasi</h2>
          <span className="ops-chip mono">{selectableEndpointStations.length} stasiun</span>
        </div>
        <div className="route-service-segbar" role="group" aria-label="Jenis layanan relasi">
          <button
            type="button"
            className={`game-btn ${newRoute.newRouteServiceType === 'passenger' || newRoute.newRouteServiceType === 'intercity' ? 'primary' : ''}`}
            aria-pressed={
              newRoute.newRouteServiceType === 'passenger' || newRoute.newRouteServiceType === 'intercity'
            }
            onClick={() => {
              sfx.click();
              newRoute.setNewRouteServiceType('passenger');
            }}
          >
            <TrainFront size={12} /> Antarkota
          </button>
          <button
            type="button"
            className={`game-btn ${newRoute.newRouteServiceType === 'commuter' ? 'primary is-krl' : ''}`}
            aria-pressed={newRoute.newRouteServiceType === 'commuter'}
            onClick={() => {
              sfx.click();
              newRoute.setNewRouteServiceType('commuter');
              if (
                !newRoute.routeName ||
                newRoute.routeName.includes('Perdana') ||
                newRoute.routeName.startsWith('KA ')
              ) {
                newRoute.setRouteName('');
              }
            }}
          >
            <Zap size={12} /> KRL
            {!isExpansionUnlocked(game, 'commuter_electrification') && (
              <Lock size={10} aria-label="Perlu R&D" />
            )}
          </button>
          <button
            type="button"
            className={`game-btn ${newRoute.newRouteServiceType === 'freight' ? 'primary is-freight' : ''}`}
            aria-pressed={newRoute.newRouteServiceType === 'freight'}
            onClick={() => {
              sfx.click();
              if (!freightExpansionUnlocked) {
                setActivePanel('research');
                return;
              }
              newRoute.setNewRouteServiceType('freight');
              const bench = getFreightMarketBenchmarkRate(
                newRoute.freightCommodityId,
                Math.max(20, candidatePath?.distanceKm ?? 150),
              );
              newRoute.setFreightRatePerTonKm(bench);
              if (!newRoute.routeName || newRoute.routeName.includes('Perdana')) {
                newRoute.setRouteName(
                  `KA Kargo ${FREIGHT_COMMODITY_CATALOG[newRoute.freightCommodityId].shortName}`,
                );
              }
            }}
          >
            {!freightExpansionUnlocked && <Lock size={10} />}
            Barang
          </button>
        </div>
        <div className="route-builder-scroll">
          {routeDraftAssignTrainId && game.trainsets[routeDraftAssignTrainId] && (
            <span className="ops-meta">
              {game.trainsets[routeDraftAssignTrainId].name} · Tugaskan setelah GAPEKA
            </span>
          )}
          <div className="route-builder-stations">
            <div
              className={
                game.tutorialStep === 3 && newRoute.newRouteRedStep === 1 ? 'tutorial-red-box' : undefined
              }
            >
              <label className="u-block u-fs-10 u-fw-800 u-c-muted u-mb-3">ASAL</label>
              <StationSearchSelect
                stations={selectableEndpointStations}
                inlineOptions
                ariaLabel="Stasiun Asal"
                value={effectiveFrom}
                onChange={(sid) => {
                  newRoute.setFromId(sid);
                  if (game.tutorialStep === 3 && newRoute.newRouteRedStep === 1)
                    newRoute.setNewRouteRedStep(2);
                }}
                placeholder="Pilih asal..."
              />
            </div>
            <div
              data-guide="route-destination"
              className={
                game.tutorialStep === 3 && newRoute.newRouteRedStep === 2 ? 'tutorial-red-box' : undefined
              }
            >
              <label className="u-block u-fs-10 u-fw-800 u-c-muted u-mb-3">TUJUAN</label>
              <StationSearchSelect
                stations={selectableEndpointStations}
                inlineOptions
                ariaLabel="Stasiun Tujuan"
                value={effectiveTo}
                onChange={(sid) => {
                  newRoute.setToId(sid);
                  if (game.tutorialStep === 3 && newRoute.newRouteRedStep === 2)
                    newRoute.setNewRouteRedStep(3);
                }}
                placeholder="Pilih tujuan..."
              />
            </div>
          </div>

          {selectableEndpointStations.length >= 4 && (
            <div>
              <label className="u-block u-fs-10 u-fw-800 u-c-muted u-mb-3">
                {isCandidateRoundTrip ? 'VIA LINGKAR' : 'VIA (OPSIONAL)'}
              </label>
              <StationSearchSelect
                stations={selectableEndpointStations.filter(
                  (s) => s.id !== effectiveFrom && s.id !== effectiveTo,
                )}
                inlineOptions
                ariaLabel="Via"
                value={effectiveVia ?? ''}
                onChange={(sid) => newRoute.setViaId(sid)}
                emptyOptionLabel={isCandidateRoundTrip ? 'Pilih stasiun via...' : 'Otomatis'}
              />
              {isCandidateRoundTrip && !effectiveVia && (
                <span className="ops-chip mono" style={{ marginTop: 5 }} data-tone="accent">
                  Lingkar {game.stations[effectiveFrom]?.code} ↻ {game.stations[effectiveTo]?.code} · pilih 1
                  via
                </span>
              )}
            </div>
          )}

          <div
            className={
              game.tutorialStep === 3 && newRoute.newRouteRedStep === 5 ? 'tutorial-red-box' : undefined
            }
          >
            <label className="u-fs-10 u-fw-800 u-c-muted">NAMA RELASI</label>
            <input
              className="game-input"
              value={newRoute.routeName}
              onChange={(e) => newRoute.setRouteName(e.target.value)}
              placeholder={
                newRoute.newRouteServiceType === 'commuter'
                  ? `KRL ${game.stations[effectiveFrom]?.code ?? 'BOO'}–${game.stations[effectiveTo]?.code ?? 'JAKK'}`
                  : newRoute.newRouteServiceType === 'freight'
                    ? 'KA Peti Kemas TPK–SBI'
                    : `KA ${game.stations[effectiveFrom]?.code ?? 'SGU'}–${game.stations[effectiveTo]?.code ?? 'ML'}`
              }
            />
          </div>

          {newRoute.newRouteServiceType === 'freight' && candidatePath && (
            <FreightRouteBuilderSection
              game={game}
              fromId={effectiveFrom}
              toId={effectiveTo}
              distanceKm={candidatePath.distanceKm}
              commodityId={newRoute.freightCommodityId}
              onChangeCommodity={newRoute.setFreightCommodityId}
              ratePerTonKm={newRoute.freightRatePerTonKm}
              onChangeRatePerTonKm={newRoute.setFreightRatePerTonKm}
              linkedContractId={newRoute.linkedContractId}
              onChangeLinkedContractId={newRoute.setLinkedContractId}
            />
          )}

          {candidatePath && candidateEfficiency ? (
            <RouteCandidateSummary
              game={game}
              newRoute={newRoute}
              effectiveFrom={effectiveFrom}
              effectiveTo={effectiveTo}
              isCandidateRoundTrip={isCandidateRoundTrip}
              candidatePath={candidatePath}
              candidateEfficiency={candidateEfficiency}
            />
          ) : (
            <div className="u-fs-11-5 u-c-vermilion">Jalur tidak terhubung</div>
          )}
        </div>
        <button
          type="button"
          data-guide="route-create"
          className={`game-btn primary ${
            game.tutorialStep === 3 && newRoute.newRouteRedStep === 5 ? 'tutorial-red-box' : ''
          }`}
          disabled={
            !candidatePath ||
            (newRoute.newRouteServiceType === 'commuter' &&
              !isRouteFullyElectrified(game, candidatePath.segmentIds))
          }
          onClick={handleCreateRoute}
        >
          {newRoute.newRouteServiceType === 'commuter' ? <Zap size={14} /> : <Plus size={14} />}{' '}
          {newRoute.newRouteServiceType === 'commuter'
            ? candidatePath && !isRouteFullyElectrified(game, candidatePath.segmentIds)
              ? 'Pasang LAA Dulu'
              : 'Buat Relasi KRL'
            : newRoute.newRouteServiceType === 'freight'
              ? 'Buat Relasi Barang'
              : 'Resmikan Relasi Baru'}
        </button>
      </section>
      <RouteDemandSection
        game={game}
        newRoute={newRoute}
        schedule={schedule}
        effectiveFrom={effectiveFrom}
        effectiveTo={effectiveTo}
        effectiveVia={effectiveVia}
        candidatePath={candidatePath}
        candidateStops={candidateStops}
      />
      <div className="game-card route-builder-preview">
        <h2>
          <Map size={16} aria-hidden="true" /> Preview Lintasan
        </h2>
        <RoutePreviewMap
          game={game}
          stationIds={candidatePath?.stationIds ?? []}
          segmentIds={candidatePath?.segmentIds ?? []}
          stopIds={candidateStops}
          viaId={effectiveVia}
        />
      </div>
    </div>
  );
}
