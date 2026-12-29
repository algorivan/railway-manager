import { Box, Crosshair, Search } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { formatTrainServiceLabel } from '../../sim/engine';
import {
  getDepotGeoPosition,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getStationPlatformUpgradeCost,
} from '../../sim/facilities';
import { LOCO_CATALOG } from '../../sim/javaData';
import { useGameStore } from '../../store/useGameStore';
import { formatRupiahCompact } from '../format';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import { SearchableSelect } from '../SearchableSelect';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, Trainset, Station } from '../../sim/types';

interface DepotLocationsTabProps {
  game: GameState;
  deployLocoId: string;
  setDeployLocoId: Dispatch<SetStateAction<string>>;
  depotSearch: string;
  setDepotSearch: Dispatch<SetStateAction<string>>;
  depotClassFilter: 'besar' | 'menengah' | 'all';
  setDepotClassFilter: Dispatch<SetStateAction<'besar' | 'menengah' | 'all'>>;
  setSelectedDepotId: Dispatch<SetStateAction<string>>;
  trains: Trainset[];
  selectedDepotId: string;
  depotStations: Station[];
}

/** Tab Depo: daftar depo stasiun dan rincian depo yang dipilih. */
export function DepotLocationsTab({
  game,
  deployLocoId,
  setDeployLocoId,
  depotSearch,
  setDepotSearch,
  depotClassFilter,
  setDepotClassFilter,
  setSelectedDepotId,
  trains,
  selectedDepotId,
  depotStations,
}: DepotLocationsTabProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openDepo3DView = useGameStore((s) => s.openDepo3DView);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
  const upgradeStationPlatforms = useGameStore((s) => s.upgradeStationPlatforms);
  const shuntTrainBetweenDepotAndPlatform = useGameStore((s) => s.shuntTrainBetweenDepotAndPlatform);
  const deployLocoToStationDepot = useGameStore((s) => s.deployLocoToStationDepot);
  // Filtered Depo list & active selection
  const filteredDepots = depotStations.filter((st) => {
    if (depotClassFilter !== 'all' && st.stationClass !== depotClassFilter) return false;
    const q = depotSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      st.name.toLowerCase().includes(q) ||
      st.code.toLowerCase().includes(q) ||
      (st.daop ?? '').toLowerCase().includes(q)
    );
  });
  const activeDepot =
    filteredDepots.find((st) => st.id === selectedDepotId) ??
    depotStations.find((st) => st.id === selectedDepotId) ??
    filteredDepots[0] ??
    depotStations[0] ??
    null;

  return (
    <div className="ws-stack">
      <div className="fleet-toolbar">
        <div className="fleet-toolbar-search">
          <Search size={13} color="var(--muted)" />
          <input
            type="text"
            placeholder="Cari depo..."
            value={depotSearch}
            onChange={(e) => setDepotSearch(e.target.value)}
          />
        </div>
        <div className="fleet-toolbar-filters">
          {(
            [
              ['all', 'Semua'],
              ['besar', 'Besar'],
              ['menengah', 'Menengah'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`game-btn ${depotClassFilter === id ? 'primary' : ''} u-p-4-8 u-fs-10`}
              onClick={() => setDepotClassFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="ws-master-detail">
        {/* Compact Scalable Depo Grid Selector */}
        <div className="ws-master-list">
          {filteredDepots.map((st) => {
            const stabledCount = trains.filter(
              (t) =>
                (t.stablingDepotStationId ?? t.lastStationId) === st.id &&
                (t.stablingLocation === 'depot' || t.status === 'parked') &&
                t.status !== 'maintenance',
            ).length;
            const spareLocosCount = Object.values(game.stationLocoDepots?.[st.id] ?? {}).reduce(
              (sum, qty) => sum + qty,
              0,
            );
            const isSelected = activeDepot?.id === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  sfx.click();
                  setSelectedDepotId(st.id);
                }}
                className={`ws-master-tile${isSelected ? ' is-selected' : ''}`}
                aria-pressed={isSelected}
              >
                <div className="u-row u-between">
                  <strong className="mono u-fs-11 u-c-ink">DEPO {st.code}</strong>
                  <span
                    className="mono u-fs-8-5 u-fw-700"
                    style={{ color: st.stationClass === 'besar' ? 'var(--cobalt)' : 'var(--muted)' }}
                  >
                    {st.stationClass === 'besar' ? 'BESAR' : 'MNG'}
                  </span>
                </div>
                <div className="u-truncate u-fs-9-5 u-c-muted">{st.name}</div>
                <div className="mono u-fs-9 u-c-ink">
                  {stabledCount} KA · {spareLocosCount} Loko
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Depo Inspector */}
        {activeDepot ? (
          (() => {
            const depGeo = getDepotGeoPosition(activeDepot);
            const totalPlatforms = getStationPlatformCount(activeDepot);
            const maxPlatforms = getStationMaxPlatformCount(activeDepot);
            const platformOcc = getStationPlatformOccupancy(game.trainsets, activeDepot.id);
            const platformUpgradeCost = getStationPlatformUpgradeCost(activeDepot, game);
            const stabledHere = trains.filter(
              (t) =>
                (t.stablingDepotStationId ?? t.lastStationId) === activeDepot.id &&
                (t.stablingLocation === 'depot' || t.status === 'parked') &&
                t.status !== 'maintenance',
            );
            const spareLocosHere = Object.entries(game.stationLocoDepots?.[activeDepot.id] ?? {}).filter(
              ([, qty]) => qty > 0,
            );
            const repairsHere = (game.locoRepairQueue ?? []).filter((j) => j.stationId === activeDepot.id);

            return (
              <div className="game-card highlight u-gap-9">
                <div className="u-row u-between u-gap-8">
                  <div>
                    <div className="u-fs-13-5 u-fw-600 u-c-ink">
                      Depo {activeDepot.name} ({activeDepot.code})
                    </div>
                  </div>
                  <div className="u-flex u-gap-6 u-wrap">
                    <button
                      type="button"
                      className="game-btn primary u-p-5-9 u-fs-10-5"
                      onClick={() => {
                        sfx.click();
                        openDepo3DView(activeDepot.id);
                      }}
                    >
                      <Box size={12} /> Lihat Depo
                    </button>
                    <button
                      type="button"
                      className="game-btn u-p-5-9 u-fs-10-5"
                      onClick={() => {
                        sfx.click();
                        focusMapLocation(depGeo.lat, depGeo.lng, 2.5);
                        setActivePanel(null);
                      }}
                    >
                      <Crosshair size={12} /> Fokus Peta
                    </button>
                  </div>
                </div>

                {/* Platform summary & upgrade */}
                <div
                  className="u-row u-between u-gap-8 u-p-6-8 u-r-8 u-bg-paper"
                  style={{ border: '1px solid var(--rule-soft)' }}
                >
                  <div className="u-row u-gap-6">
                    <span className="u-fs-11 u-fw-700">
                      Peron {activeDepot.code}:{' '}
                      <strong className="mono">
                        {platformOcc.size}/{totalPlatforms}
                      </strong>{' '}
                      (maks {maxPlatforms})
                    </span>
                    <InfoGuideButton topic="platforms" />
                  </div>
                  {platformUpgradeCost !== null ? (
                    <button
                      type="button"
                      className="game-btn primary u-p-4-8 u-fs-10"
                      disabled={game.cash < platformUpgradeCost}
                      onClick={() => upgradeStationPlatforms(activeDepot.id)}
                    >
                      +1 Peron <PriceTag amount={platformUpgradeCost} size="xs" />
                    </button>
                  ) : (
                    <span className="mono u-fs-10 u-c-emerald u-fw-700">Maksimal</span>
                  )}
                </div>

                {/* Stabled KA in this Depo */}
                <div className="u-grid u-gap-5">
                  <div className="u-fs-10-5 u-fw-800 u-c-muted">
                    KA SINGGAH DI DEPO ({stabledHere.length})
                  </div>
                  {stabledHere.length === 0 ? (
                    <div className="u-fs-11 u-c-muted">Tidak ada KA singgah di Depo {activeDepot.code}</div>
                  ) : (
                    stabledHere.map((tr) => (
                      <div
                        className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-bg-paper"
                        key={tr.id}
                        style={{ border: '1px solid var(--rule-soft)' }}
                      >
                        <div className="u-min-w-0">
                          <strong className="u-fs-11">{formatTrainServiceLabel(game, tr)}</strong>
                          <div className="mono u-fs-9-5 u-c-muted">
                            {tr.status === 'parked' ? 'Parkir' : 'Menunggu jadwal'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="game-btn u-p-4-8 u-fs-10 u-shrink-0"
                          onClick={() => shuntTrainBetweenDepotAndPlatform(tr.id, 'station_platform')}
                        >
                          Langsir ke Peron
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Stationed Spare Locomotives & Quick Deploy */}
                <div
                  className="u-grid u-gap-6"
                  style={{ paddingTop: 6, borderTop: '1px dashed var(--rule-soft)' }}
                >
                  <div className="u-fs-10-5 u-fw-800 u-c-muted">
                    LOKOMOTIF CADANGAN DEPO {activeDepot.code}
                  </div>
                  {spareLocosHere.length > 0 ? (
                    <div className="u-flex u-wrap u-gap-5">
                      {spareLocosHere.map(([lid, qty]) => (
                        <span key={lid} className="badge-tag mono u-bg-cobalt-soft u-c-cobalt">
                          {LOCO_CATALOG[lid]?.code ?? lid} ×{qty}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="u-fs-10-5 u-c-muted">Belum ada loko cadangan</div>
                  )}

                  <div className="u-row u-gap-6">
                    <SearchableSelect
                      style={{ flex: 1, minWidth: 0 }}
                      value={deployLocoId}
                      searchPlaceholder="Pilih lokomotif..."
                      options={Object.values(LOCO_CATALOG).map((l) => ({
                        value: l.id,
                        label: l.code,
                        sublabel: l.floodCapable ? 'Tahan Banjir' : formatRupiahCompact(l.purchasePrice),
                      }))}
                      onChange={setDeployLocoId}
                    />
                    <button
                      type="button"
                      className="game-btn primary u-p-6-9 u-fs-10 u-shrink-0"
                      onClick={() => deployLocoToStationDepot(deployLocoId, activeDepot.id)}
                    >
                      Taruh Loko
                    </button>
                  </div>

                  {repairsHere.length > 0 && (
                    <div className="u-grid u-gap-3">
                      <span className="u-fs-10 u-fw-800 u-c-muted">SERVIS LOKOMOTIF AKTIF</span>
                      {repairsHere.map((j) => (
                        <div key={j.id} className="mono u-fs-10 u-c-ink">
                          • {LOCO_CATALOG[j.locoSpecId]?.code ?? j.locoSpecId} / sisa{' '}
                          {Math.max(1, Math.ceil(j.remainingSimSec / 60))} mnt
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()
        ) : (
          <div className="game-card u-fs-11-5 u-c-muted">Depo tidak ditemukan</div>
        )}
      </div>
    </div>
  );
}
