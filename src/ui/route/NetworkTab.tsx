import { Search, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { evaluateSegmentUnlock, getInterCityCorridorBundles } from '../../sim/engine';
import type { GameState, Station, Route } from '../../sim/types';
import type { CorridorFilterState } from './routePanelState';
import { CorridorCard } from './CorridorCard';

interface NetworkTabProps {
  game: GameState;
  corridors: CorridorFilterState;
  unlockedStations: Station[];
  routes: Route[];
}

/** Tab Jaringan: membuka koridor baru. */
export function NetworkTab({ game, corridors, unlockedStations, routes }: NetworkTabProps) {
  const allStationsCount = Object.values(game.stations).filter((s) => !s.isJunctionNode).length;
  const ketapangUnlocked = Boolean(game.stations['BWI']?.unlocked);
  const ownedTrainsCount = Object.keys(game.trainsets).length;
  const configuredGapekaCount = routes.filter((r) => r.schedule?.configured).length;

  return (
    <div className="u-col u-gap-10">
      {/* Trans-Java -> Banyuwangi Ketapang Expansion Tracker */}
      <div
        className="game-card highlight"
        style={{
          background: ketapangUnlocked ? 'var(--emerald-soft)' : 'var(--cobalt-soft)',
          borderColor: ketapangUnlocked ? 'var(--emerald)' : 'var(--cobalt)',
        }}
      >
        <div className="u-row u-between u-gap-6">
          <div
            className="u-fs-12 u-fw-800"
            style={{ color: ketapangUnlocked ? 'var(--emerald)' : 'var(--cobalt)' }}
          >
            {ketapangUnlocked
              ? 'KORIDOR TRANS-JAWA HINGGA KETAPANG (BWI) TERBUKA'
              : 'EKSPEDISI LINTAS JAWA → BANYUWANGI KETAPANG (BWI)'}
          </div>
          <span className="mono u-fs-11 u-fw-800">
            {unlockedStations.length}/{allStationsCount} Stasiun
          </span>
        </div>
        <div className="meter-track" style={{ height: 7 }}>
          <div
            className="meter-fill"
            style={{
              width: `${Math.round((unlockedStations.length / Math.max(1, allStationsCount)) * 100)}%`,
              background: ketapangUnlocked ? 'var(--emerald)' : 'var(--cobalt)',
            }}
          />
        </div>
        <div className="gapeka-kpi-strip">
          <div className="gapeka-kpi-cell">
            <span className="gapeka-kpi-label">ARMADA</span>
            <strong className="mono u-fs-12">{ownedTrainsCount}</strong>
          </div>
          <div className="gapeka-kpi-cell">
            <span className="gapeka-kpi-label">TRIP</span>
            <strong className="mono u-fs-12">{game.totalTripsCompleted}</strong>
          </div>
          <div className="gapeka-kpi-cell">
            <span className="gapeka-kpi-label">OTP</span>
            <strong
              className="mono u-fs-12"
              style={{ color: game.otpPercent >= 80 ? 'var(--emerald)' : 'var(--amber)' }}
            >
              {Math.round(game.otpPercent)}%
            </strong>
          </div>
          <div className="gapeka-kpi-cell">
            <span className="gapeka-kpi-label">GAPEKA</span>
            <strong className="mono u-fs-12">{configuredGapekaCount}</strong>
          </div>
        </div>
      </div>

      {(() => {
        const allBundles = getInterCityCorridorBundles(game)
          .map((corridor) => ({
            corridor,
            evalU: evaluateSegmentUnlock(game, corridor.id),
          }))
          .sort((a, b) => {
            const rank = (c: typeof a.corridor, e: typeof a.evalU) =>
              e.canUnlock ? 0 : !c.unlocked && e.isConnected ? 1 : !c.unlocked ? 2 : 3;
            return rank(a.corridor, a.evalU) - rank(b.corridor, b.evalU);
          });

        const cq = corridors.corridorSearch.trim().toLowerCase();
        const filteredBundles = allBundles.filter(({ corridor, evalU }) => {
          if (corridors.corridorFilter === 'ready' && !evalU.canUnlock) return false;
          if (corridors.corridorFilter === 'locked' && corridor.unlocked) return false;
          if (corridors.corridorFilter === 'unlocked' && !corridor.unlocked) return false;
          if (corridors.corridorFilter === 'heritage' && !corridor.isInactive) return false;
          if (!cq) return true;
          const stHay = corridor.stationIds
            .map((sid) => `${sid} ${game.stations[sid]?.code ?? ''} ${game.stations[sid]?.name ?? ''}`)
            .join(' ');
          return `${corridor.title} ${evalU.tierLabel} ${stHay}`.toLowerCase().includes(cq);
        });

        return (
          <div className="u-col u-gap-8">
            <div className="game-card u-p-7-9 u-gap-6 u-bg-paper">
              <div
                className="u-row u-gap-6 u-p-4-8 u-bg-surface"
                style={{ border: '1px solid var(--rule-soft)' }}
              >
                <Search size={13} color="var(--muted)" />
                <input
                  className="u-border-none u-bg-none u-fs-11-5 u-fw-600 u-w-full u-c-ink"
                  type="text"
                  value={corridors.corridorSearch}
                  onChange={(e) => corridors.setCorridorSearch(e.target.value)}
                  placeholder="Cari koridor, kota, atau stasiun..."
                  style={{ outline: 'none' }}
                />
                {corridors.corridorSearch && (
                  <button
                    className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
                    type="button"
                    onClick={() => corridors.setCorridorSearch('')}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
              <div className="u-flex u-gap-4 u-wrap">
                {(
                  [
                    ['all', `Semua (${allBundles.length})`],
                    ['ready', `Siap Buka (${allBundles.filter((x) => x.evalU.canUnlock).length})`],
                    ['locked', `Terkunci (${allBundles.filter((x) => !x.corridor.unlocked).length})`],
                    ['unlocked', `Terbuka (${allBundles.filter((x) => x.corridor.unlocked).length})`],
                    ['heritage', `Heritage (${allBundles.filter((x) => x.corridor.isInactive).length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`game-btn ${corridors.corridorFilter === id ? 'primary' : ''} u-p-3-7 u-fs-9-5`}
                    onClick={() => {
                      sfx.click();
                      corridors.setCorridorFilter(id);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredBundles.length === 0 ? (
              <div className="game-card">
                <div className="u-fs-11-5 u-c-muted">Tidak ada hasil</div>
              </div>
            ) : (
              filteredBundles.map(({ corridor, evalU }) => (
                <CorridorCard
                  key={corridor.id}
                  game={game}
                  corridors={corridors}
                  corridor={corridor}
                  evalU={evalU}
                />
              ))
            )}
          </div>
        );
      })()}
    </div>
  );
}
