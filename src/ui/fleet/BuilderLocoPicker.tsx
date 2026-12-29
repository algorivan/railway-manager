import { Lock } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { LOCO_CATALOG } from '../../sim/javaData';
import { getResearchNodeRequirementForSpec, isLocoUnlockedByResearch } from '../../sim/researchTree';
import { useGameStore } from '../../store/useGameStore';
import { DoubleTractionIcon } from '../FreightIcons';
import { PriceTag } from '../PriceTag';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import type { GameState, DepotInventory } from '../../sim/types';
import type { FleetBuilderState } from './fleetPanelState';

interface BuilderLocoPickerProps {
  game: GameState;
  builder: FleetBuilderState;
  livery: 'modern';
  inv: DepotInventory;
  tut2NextTarget: 'loco' | 'k3' | 'p' | 'buy' | null;
  doubleTractionUnlocked: boolean;
  activeSecondaryLocoId: string | null;
}

/** Nama rangkaian dan pilihan lokomotif. */
export function BuilderLocoPicker({
  game,
  builder,
  livery,
  inv,
  tut2NextTarget,
  doubleTractionUnlocked,
  activeSecondaryLocoId,
}: BuilderLocoPickerProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  return (
    <div className="game-card">
      <label className="u-fs-10-5 u-fw-800 u-c-muted">NAMA RANGKAIAN</label>
      <input
        className="game-input"
        value={builder.newName}
        onChange={(e) => builder.setNewName(e.target.value)}
        placeholder={builder.builderMode === 'freight' ? 'KA Barang 01' : 'Trainset 01'}
      />

      <label className="u-fs-10-5 u-fw-800 u-c-muted u-mt-4">
        {builder.builderMode === 'krl'
          ? 'PILIH SERI KRL COMMUTER (GEN 1 → GEN 3)'
          : `PILIH LOKOMOTIF ${builder.builderMode === 'freight' ? '(UTAMA)' : ''}`}
      </label>
      <div className="u-col u-gap-6">
        {Object.values(LOCO_CATALOG)
          .filter((l) =>
            builder.builderMode === 'krl'
              ? l.tractionType === 'electric_emu'
              : l.tractionType !== 'electric_emu',
          )
          .map((l) => {
            const invQty = inv.locomotives[l.id] ?? 0;
            const unlocked = isLocoUnlockedByResearch(game, l.id);
            const reqNode = unlocked ? null : getResearchNodeRequirementForSpec('loco', l.id);
            return (
              <button
                key={l.id}
                type="button"
                className={`catalog-unit-card ${builder.locoId === l.id ? 'selected' : ''} ${
                  tut2NextTarget === 'loco' && l.id === 'CC201' ? 'tutorial-red-box' : ''
                }`}
                style={!unlocked ? { opacity: 0.68, borderStyle: 'dashed' } : undefined}
                onClick={() => {
                  sfx.click();
                  if (!unlocked) {
                    setActivePanel('research');
                    return;
                  }
                  builder.setLocoId(l.id);
                  if (l.tractionType === 'electric_emu' && l.pairedMotorCarId) {
                    const targetCount = Math.max(3, Math.min(l.maxCarriages, builder.carriages.length || 7));
                    builder.setCarriages(Array(targetCount).fill(l.pairedMotorCarId));
                    builder.setCarriageConfigs([]);
                  }
                }}
              >
                <div className="catalog-unit-thumb">
                  <RealTrainUnitSvg
                    kind="loco"
                    specId={l.id}
                    livery={livery}
                    view="side-card"
                    hideBadge
                    title={l.name}
                  />
                </div>
                <div className="u-flex-1 u-min-w-0 u-text-left">
                  <div className="u-row u-between u-gap-6">
                    <span className="u-iflex u-items-center u-gap-5">
                      <strong className="u-fs-12">{l.code}</strong>
                      {l.freightSpecialized && (
                        <span className="badge-tag mono u-bg-amber-ink u-c-white u-fs-8 u-p-1-4">
                          KARGO BERAT
                        </span>
                      )}
                      {!unlocked && (
                        <span
                          className="badge-tag mono u-iflex u-bg-violet-soft u-c-violet-ink u-fs-8-5 u-items-center u-gap-3"
                          style={{ padding: '1px 5px' }}
                        >
                          <Lock size={9} /> R&amp;D
                        </span>
                      )}
                      {unlocked && invQty > 0 && (
                        <span
                          className="badge-tag mono u-bg-emerald u-c-white u-fs-8-5"
                          style={{ padding: '1px 5px' }}
                        >
                          GUDANG ×{invQty}
                        </span>
                      )}
                    </span>
                    {!unlocked ? (
                      <span className="mono u-fs-10-5 u-fw-800 u-c-violet">Buka di R&amp;D</span>
                    ) : invQty > 0 ? (
                      <PriceTag label="Gratis" suffix="Gudang" tone="free" size="xs" />
                    ) : (
                      <PriceTag amount={l.purchasePrice} tone="price" size="xs" />
                    )}
                  </div>
                  <div className="u-fs-10-5 u-mt-1" style={{ opacity: 0.85 }}>
                    {unlocked
                      ? l.tractionType === 'electric_emu'
                        ? `${l.maxSpeedKmh} km/j · ${(l.seats ?? 54) + (l.standingCapacity ?? 106)} pax`
                        : `${l.maxSpeedKmh} km/j · ${l.maxCarriages} ${l.freightSpecialized ? 'gerbong' : 'kereta'}`
                      : `Riset "${reqNode?.title ?? 'R&D'}"`}
                  </div>
                </div>
              </button>
            );
          })}
      </div>

      {/* Traksi Ganda (Double Traction) Section for Freight Mode */}
      {builder.builderMode === 'freight' && (
        <div
          className="u-grid u-mt-6 u-p-7-9 u-r-8 u-gap-6"
          style={{
            background: activeSecondaryLocoId ? 'rgba(217,119,6,0.1)' : 'var(--paper)',
            border: `1px solid ${activeSecondaryLocoId ? '#d97706' : 'var(--rule-soft)'}`,
          }}
        >
          <div className="u-row u-between u-gap-6">
            <span className="u-iflex u-items-center u-gap-5 u-fs-10-5 u-fw-800 u-c-amber-ink">
              <DoubleTractionIcon size={15} /> Traksi Ganda (2 Lokomotif)
            </span>
            {!doubleTractionUnlocked ? (
              <button
                type="button"
                className="game-btn u-p-3-7 u-fs-9-5"
                onClick={() => {
                  sfx.click();
                  setActivePanel('research');
                }}
              >
                <Lock size={10} /> Riset di R&amp;D
              </button>
            ) : (
              <button
                type="button"
                className={`game-btn ${activeSecondaryLocoId ? 'primary' : ''} u-p-3-8 u-fs-9-5`}
                onClick={() => {
                  sfx.click();
                  builder.setSecondaryLocoId((prev) => (prev ? null : builder.locoId));
                }}
              >
                {activeSecondaryLocoId ? 'Nonaktifkan' : '+ Tambah Loko ke-2'}
              </button>
            )}
          </div>
          <div className="u-fs-9-5 u-c-muted">
            {doubleTractionUnlocked ? '+90% daya tarik & tangki solar ganda.' : 'Terkunci · Riset di R&D.'}
          </div>
          {doubleTractionUnlocked && activeSecondaryLocoId && (
            <div className="u-flex u-gap-5 u-wrap">
              {Object.values(LOCO_CATALOG)
                .filter((l) => isLocoUnlockedByResearch(game, l.id))
                .map((l) => (
                  <button
                    key={`sec_${l.id}`}
                    type="button"
                    className={`game-btn ${activeSecondaryLocoId === l.id ? 'primary' : ''} u-p-3-7 u-fs-9-5`}
                    onClick={() => {
                      sfx.click();
                      builder.setSecondaryLocoId(l.id);
                    }}
                  >
                    {l.code} (+{Math.round(l.maxWeightTons * 0.9)}t)
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
