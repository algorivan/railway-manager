import { TrainFront, Users } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isFreightRoute } from '../../sim/freight';
import { evaluateCorridorSupplyDemand } from '../../sim/engine';
import { getRouteYesterday } from '../../sim/classMarket';
import type { Route, GameState } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { FreightContractsBoard, FreightRouteDetailCard } from '../FreightRouteSection';
import type { Dispatch, SetStateAction } from 'react';
import type { RouteDetailState, ScheduleDraftState } from './routePanelState';
import { RouteTitleActions } from './RouteTitleActions';
import { ClassFareEditor } from './ClassFareEditor';
import { LocalTariffEditor } from './LocalTariffEditor';

interface RouteFareEditorProps {
  game: GameState;
  detail: RouteDetailState;
  schedule: ScheduleDraftState;
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  activeSchedRoute: Route;
}

/** Tarif, layanan, dan segmen lokal satu relasi. */
export function RouteFareEditor({ game, detail, schedule, setTab, activeSchedRoute }: RouteFareEditorProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const r = activeSchedRoute;
  const sd = evaluateCorridorSupplyDemand(game, r.stationIds, r.stopStationIds, r.serviceType);

  const yesterday = getRouteYesterday(game, r);

  const moodColor = (m: string) =>
    m === 'overcrowd'
      ? 'var(--vermilion)'
      : m === 'murah'
        ? 'var(--cobalt)'
        : m === 'ideal'
          ? 'var(--emerald)'
          : m === 'mahal'
            ? 'var(--amber)'
            : 'var(--vermilion)';

  const stColor =
    sd.demandStatus === 'deficit'
      ? 'var(--emerald)'
      : sd.demandStatus === 'potential'
        ? 'var(--cobalt)'
        : sd.demandStatus === 'balanced'
          ? 'var(--amber)'
          : 'var(--vermilion)';

  return (
    <div className="game-card route-fare-editor">
      {/* Route Path + Rename / Delete Actions */}
      <RouteTitleActions game={game} detail={detail} schedule={schedule} r={r} />

      {/* Supply & Demand Compact Strip / Freight Detail */}
      {isFreightRoute(r) ? (
        <FreightRouteDetailCard game={game} route={r} />
      ) : (
        <>
          <div
            className="u-row u-bg-surface-alt u-between u-gap-8 u-wrap u-fs-10-5"
            style={{ padding: '8px 11px', borderRadius: 14 }}
          >
            <span className="u-iflex u-items-center u-gap-4">
              <Users size={11} color="var(--cobalt)" />
              Demand <strong className="mono">{sd.dailyDemandPax.toLocaleString('id-ID')}</strong>
            </span>
            <span>
              Suplai{' '}
              <strong className="mono u-c-cobalt">{sd.existingDailySupplyPax.toLocaleString('id-ID')}</strong>
            </span>
            {yesterday && (
              <span>
                Kemarin <strong className="mono">{yesterday.trips ?? 0}</strong> trip
              </span>
            )}
            <span
              className="badge-tag mono u-c-white u-fs-9"
              style={{ background: stColor, padding: '2px 8px' }}
            >
              {sd.demandStatusLabel}
            </span>
          </div>

          {/* Class Fares Header + Tarif Ideal */}
          <ClassFareEditor game={game} schedule={schedule} setTab={setTab} r={r} moodColor={moodColor} />

          {/* Local Station-to-Station Segment Tariff Sub-Dropdown */}
          <LocalTariffEditor game={game} detail={detail} r={r} moodColor={moodColor} />
        </>
      )}

      <button
        type="button"
        className="game-btn primary u-p-6-10 u-fs-10-5"
        onClick={() => {
          sfx.milestone();
          setActivePanel('fleet');
        }}
      >
        <TrainFront size={13} /> Pilih Armada →
      </button>
      <FreightContractsBoard game={game} />
    </div>
  );
}
