import { Box, Crosshair, Lock, Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { getBalaiYasaGeoPosition } from '../../sim/facilities';
import { useGameStore } from '../../store/useGameStore';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, BalaiYasaFacility, Trainset } from '../../sim/types';

interface BalaiYasaTabProps {
  game: GameState;
  byFilter: 'all' | 'unlocked' | 'locked';
  setByFilter: Dispatch<SetStateAction<'all' | 'unlocked' | 'locked'>>;
  setSelectedById: Dispatch<SetStateAction<string>>;
  balaiYasaList: BalaiYasaFacility[];
  balaiYasaSlots: number;
  balaiYasaLevel: number;
  balaiYasaUpgradeCost: number;
  activeBalaiYasaMaint: Trainset[];
  unlockedByCount: number;
  selectedById: string;
}

/** Tab Balai Yasa: daftar bengkel besar dan slot perawatannya. */
export function BalaiYasaTab({
  game,
  byFilter,
  setByFilter,
  setSelectedById,
  balaiYasaList,
  balaiYasaSlots,
  balaiYasaLevel,
  balaiYasaUpgradeCost,
  activeBalaiYasaMaint,
  unlockedByCount,
  selectedById,
}: BalaiYasaTabProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);
  const openBalaiYasa3DView = useGameStore((s) => s.openBalaiYasa3DView);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
  const upgradeBalaiYasaSlots = useGameStore((s) => s.upgradeBalaiYasaSlots);
  const unlockBalaiYasa = useGameStore((s) => s.unlockBalaiYasa);
  // Filtered Balai Yasa list & active selection
  const filteredBalaiYasa = balaiYasaList.filter((by) => {
    if (byFilter === 'unlocked') return by.unlocked;
    if (byFilter === 'locked') return !by.unlocked;
    return true;
  });
  const activeBalaiYasa =
    filteredBalaiYasa.find((by) => by.id === selectedById) ??
    balaiYasaList.find((by) => by.id === selectedById) ??
    filteredBalaiYasa[0] ??
    balaiYasaList[0] ??
    null;

  return (
    <div className="ws-stack">
      <div className="u-row u-between u-gap-6">
        <div className="u-flex u-gap-5">
          {(
            [
              ['all', `Semua (${balaiYasaList.length})`],
              ['unlocked', `Aktif (${unlockedByCount})`],
              ['locked', `Terkunci (${balaiYasaList.length - unlockedByCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`game-btn ${byFilter === id ? 'primary' : ''} u-p-4-9 u-fs-10`}
              onClick={() => setByFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <InfoGuideButton topic="depo_by" />
      </div>

      <div className="ws-master-detail">
        <div className="ws-master-list">
          {filteredBalaiYasa.map((by) => {
            const isSelected = activeBalaiYasa?.id === by.id;
            const activeHere = activeBalaiYasaMaint.filter(
              (t) => t.maintenance?.activeBalaiYasaName === by.name,
            ).length;
            return (
              <button
                key={by.id}
                type="button"
                onClick={() => {
                  sfx.click();
                  setSelectedById(by.id);
                }}
                className={`ws-master-tile${isSelected ? ' is-selected' : ''}${by.unlocked ? ' tone-orange' : ''}`}
                aria-pressed={isSelected}
              >
                <div className="u-row u-between u-gap-4">
                  <strong className="u-fs-11" style={{ color: by.unlocked ? '#b45309' : 'var(--muted)' }}>
                    {by.code}
                  </strong>
                  <span
                    className="mono u-fs-8-5 u-fw-800 u-r-4"
                    style={{
                      padding: '1px 5px',
                      background: by.unlocked ? 'rgba(15,118,110,0.12)' : 'var(--surface-alt)',
                      color: by.unlocked ? '#0f766e' : 'var(--muted)',
                    }}
                  >
                    {by.unlocked ? 'AKTIF' : 'KUNCI'}
                  </span>
                </div>
                <div className="u-fs-9-5 u-c-ink u-fw-600">{by.name.replace('Balai Yasa ', '')}</div>
                <div className="mono u-fs-9 u-c-muted">
                  {by.unlocked ? `PA aktif: ${activeHere}` : <PriceTag amount={by.unlockCost} size="xs" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Balai Yasa Inspector */}
        {activeBalaiYasa &&
          (() => {
            const hostSt = game.stations[activeBalaiYasa.stationId];
            const hasAdjUnlocked = Object.values(game.segments).some(
              (seg) =>
                seg.unlocked &&
                (seg.fromId === activeBalaiYasa.stationId || seg.toId === activeBalaiYasa.stationId),
            );
            const corridorReady = Boolean(hostSt?.unlocked || hasAdjUnlocked);
            const canUnlock =
              !activeBalaiYasa.unlocked && corridorReady && game.cash >= activeBalaiYasa.unlockCost;
            const byGeo = getBalaiYasaGeoPosition(activeBalaiYasa, game.stations);
            const paHere = activeBalaiYasaMaint.filter(
              (t) => t.maintenance?.activeBalaiYasaName === activeBalaiYasa.name,
            );

            return (
              <div className="game-card highlight u-gap-9">
                <div className="u-row u-between u-gap-8">
                  <div>
                    <div className="u-fs-13 u-fw-800 u-c-ink">{activeBalaiYasa.name}</div>
                    <div className="mono u-fs-10 u-c-muted">
                      {activeBalaiYasa.regionLabel} · Cabang {activeBalaiYasa.stationId}
                    </div>
                  </div>
                  <div className="u-flex u-gap-6 u-wrap">
                    {activeBalaiYasa.unlocked && (
                      <button
                        type="button"
                        className="game-btn primary u-p-5-9 u-fs-10-5"
                        onClick={() => {
                          sfx.click();
                          openBalaiYasa3DView(activeBalaiYasa.id);
                        }}
                      >
                        <Box size={12} /> Lihat Balai Yasa
                      </button>
                    )}
                    {byGeo && (
                      <button
                        type="button"
                        className="game-btn u-p-5-9 u-fs-10-5"
                        onClick={() => {
                          sfx.click();
                          focusMapLocation(byGeo.lat, byGeo.lng, 2.5);
                          setActivePanel(null);
                        }}
                      >
                        <Crosshair size={12} /> Fokus Peta
                      </button>
                    )}
                  </div>
                </div>

                {activeBalaiYasa.unlocked ? (
                  <>
                    <div className="u-flex u-gap-6 u-wrap">
                      <button
                        type="button"
                        className="fleet-rakit-btn u-flex-1"
                        onClick={() => {
                          sfx.click();
                          openFleetAssembly(activeBalaiYasa.id);
                        }}
                      >
                        <Plus size={13} /> Rakit Armada di {activeBalaiYasa.code}
                      </button>
                      <button
                        type="button"
                        className="game-btn u-p-6-10 u-fs-10-5"
                        disabled={balaiYasaLevel >= 5 || game.cash < balaiYasaUpgradeCost}
                        onClick={upgradeBalaiYasaSlots}
                      >
                        {balaiYasaLevel >= 5 ? (
                          `Bay PA Maks (${balaiYasaSlots})`
                        ) : (
                          <>
                            +1 Bay PA <PriceTag amount={balaiYasaUpgradeCost} size="xs" />
                          </>
                        )}
                      </button>
                    </div>

                    <div
                      className="u-grid u-gap-4 u-p-6-8 u-r-8 u-bg-paper"
                      style={{ border: '1px solid var(--rule-soft)' }}
                    >
                      <div className="mono u-fs-10 u-fw-700 u-c-muted">
                        OVERHAUL PA DI SINI ({paHere.length}) · TOTAL BAY {activeBalaiYasaMaint.length}/
                        {balaiYasaSlots}
                      </div>
                      {paHere.length === 0 ? (
                        <div className="u-fs-10-5 u-c-muted">Tidak ada antrean PA</div>
                      ) : (
                        paHere.map((tr) => (
                          <div key={tr.id} className="mono u-fs-10-5 u-c-amber-ink">
                            • {tr.name} / sisa {Math.max(1, Math.ceil(tr.timerSimSec / 3600))}j sim
                          </div>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    className="game-btn primary u-fs-11"
                    style={{ padding: '8px 12px' }}
                    disabled={!canUnlock}
                    onClick={() => unlockBalaiYasa(activeBalaiYasa.id)}
                  >
                    <Lock size={12} />{' '}
                    {corridorReady ? (
                      <>
                        Buka {activeBalaiYasa.name} <PriceTag amount={activeBalaiYasa.unlockCost} size="xs" />
                      </>
                    ) : (
                      `Buka Jalur ${activeBalaiYasa.stationId} Terlebih Dahulu`
                    )}
                  </button>
                )}
              </div>
            );
          })()}
      </div>
    </div>
  );
}
