import { ChevronDown, ChevronUp, Eye } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { getRescueUnitConsist, getRescueUnitGeoPosition } from '../../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../../sim/javaData';
import { useGameStore } from '../../store/useGameStore';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import type { GameState, RescueUnit } from '../../sim/types';
import type { FleetCardState } from './fleetPanelState';

interface FleetRescueCardProps {
  game: GameState;
  cards: FleetCardState;
  ru: RescueUnit;
}

/** Satu kartu kereta penolong. */
export function FleetRescueCard({ game, cards, ru }: FleetRescueCardProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
  const consist = getRescueUnitConsist(ru);
  const isExpanded = cards.expandedTrainId === ru.id;
  const homeSt = game.stations[ru.homeDepotStationId];
  const curSt = game.stations[ru.currentStationId];
  const ruLocKind: 'alert' | 'depot' | 'line' =
    ru.status === 'en_route' || ru.status === 'recovering'
      ? 'alert'
      : ru.status === 'returning'
        ? 'line'
        : 'depot';
  const ruLocLabel =
    ru.status === 'en_route'
      ? `Prioritas · Menuju ${curSt?.code ?? ru.currentStationId}`
      : ru.status === 'recovering'
        ? `Evakuasi · ${curSt?.name ?? ru.currentStationId}`
        : ru.status === 'returning'
          ? `Kembali ke Depo ${homeSt?.code ?? ru.homeDepotStationId}`
          : `Depo ${homeSt?.name ?? ru.homeDepotStationId}`;

  return (
    <div
      className={`game-card fleet-card${ru.status !== 'standby' ? ' highlight' : ''}${isExpanded ? ' is-open' : ''}`}
    >
      <button
        type="button"
        className="fleet-card-head fleet-card-bar"
        aria-expanded={isExpanded}
        onClick={() => {
          sfx.click();
          cards.setExpandedTrainId(isExpanded ? null : ru.id);
          cards.setExpandedMode('menu');
        }}
      >
        <strong className="fleet-card-name u-iflex u-items-center u-gap-5 u-wrap">
          <span className="badge-tag mono u-bg-amber-strong u-c-white u-fs-8" style={{ padding: '1px 5px' }}>
            EVAKUASI · {ru.code}
          </span>
          <span>{ru.name}</span>
        </strong>
        <span className="fleet-card-bar-right">
          <span className="fleet-card-location" data-kind={ruLocKind}>
            <span className="fleet-card-dot" aria-hidden="true" />
            <span className="fleet-card-location-text">{ruLocLabel}</span>
          </span>
          <span className="fleet-card-chevron" aria-hidden="true">
            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </span>
      </button>

      {isExpanded && (
        <div className="fleet-card-body u-grid u-gap-8" style={{ paddingTop: 8 }}>
          <div className="consist-strip" style={{ overflowX: 'auto' }}>
            {consist.carriageSpecIds.map((cid, idx) => {
              const rSpec = MAINTENANCE_RESCUE_CATALOG[cid];
              const cSpec = CARRIAGE_CATALOG[cid];
              return (
                <RealTrainUnitSvg
                  key={`${ru.id}_${cid}_${idx}`}
                  kind={rSpec ? 'special' : 'coach'}
                  specId={cid}
                  livery={consist.livery}
                  title={rSpec?.name ?? cSpec?.name ?? cid}
                  compact
                  view="consist"
                />
              );
            })}
            <RealTrainUnitSvg
              kind="loco"
              specId={consist.locoSpecId}
              livery={consist.livery}
              title={LOCO_CATALOG[consist.locoSpecId]?.name ?? consist.locoSpecId}
              compact
              view="consist"
            />
          </div>
          <div className="mono u-flex u-wrap u-gap-8 u-fs-10 u-c-muted">
            <span>
              {LOCO_CATALOG[consist.locoSpecId]?.code ?? consist.locoSpecId} +{' '}
              {consist.carriageSpecIds.length} Sarana
            </span>
            <span>· {consist.totalLengthM} m</span>
            <span>· Kondisi {Math.round(consist.condition)}%</span>
            <span>· {ru.rescuesCompleted}× evakuasi</span>
          </div>
          <div className="u-flex u-gap-6 u-wrap">
            <button
              type="button"
              className="game-btn primary u-p-5-10 u-fs-10-5"
              onClick={() => {
                sfx.horn();
                const geo = getRescueUnitGeoPosition(game, ru);
                setActivePanel(null);
                focusMapLocation(geo.lat, geo.lng, 2.2);
                setSelectedTrainId(ru.id);
                setFollowTrainId(ru.id);
              }}
            >
              <Eye size={12} /> Buka di Peta &amp; Evakuasi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
