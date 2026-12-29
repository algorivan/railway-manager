import { Check, Copy, Eye, Minus, Palette, Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isElectricEmuCarriage } from '../../sim/economy';
import { getBatchTrainsetBuildCostBreakdown } from '../../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import { isCarriageUnlockedByResearch, isLocoUnlockedByResearch } from '../../sim/researchTree';
import { useGameStore } from '../../store/useGameStore';
import { FleetMaintenanceDetail } from '../FleetMaintenanceDetail';
import { PriceTag } from '../PriceTag';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import type { ConsistMetrics, GameState, Trainset } from '../../sim/types';
import type { FleetCardState } from './fleetPanelState';

interface TrainDetailSectionProps {
  game: GameState;
  cards: FleetCardState;
  storedLocoEntries: [string, number][];
  storedCarriageEntries: [string, number][];
  t: Trainset;
  m: ConsistMetrics;
}

/** Rincian rangkaian: perawatan, ganti nama, duplikat, dan susunan. */
export function TrainDetailSection({
  game,
  cards,
  storedLocoEntries,
  storedCarriageEntries,
  t,
  m,
}: TrainDetailSectionProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const renameTrainset = useGameStore((s) => s.renameTrainset);
  const detachCarriageFromTrainset = useGameStore((s) => s.detachCarriageFromTrainset);
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);
  const swapTrainsetLocoFromInventory = useGameStore((s) => s.swapTrainsetLocoFromInventory);
  const duplicateTrainset = useGameStore((s) => s.duplicateTrainset);
  const openLiveryStudio = useGameStore((s) => s.openLiveryStudio);
  const isTrainOnLine =
    t.routeId !== null && t.status !== 'parked' && t.status !== 'maintenance' && t.status !== 'breakdown';

  return (
    <>
      <FleetMaintenanceDetail game={game} train={t} />
      {/* Rename & Detailed Specs */}
      <div className="u-row u-between u-gap-6 u-wrap">
        {cards.editingTrainId === t.id ? (
          <form
            className="u-row u-gap-4 u-flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              renameTrainset(t.id, cards.editTrainName);
              cards.setEditingTrainId(null);
            }}
          >
            <input
              className="game-input u-p-4-7 u-fs-11-5"
              value={cards.editTrainName}
              maxLength={42}
              autoFocus
              onChange={(e) => cards.setEditTrainName(e.target.value)}
            />
            <button type="submit" className="game-btn primary u-p-4-7" title="Simpan nama">
              <Check size={12} />
            </button>
            <button type="button" className="game-btn u-p-4-6" onClick={() => cards.setEditingTrainId(null)}>
              <X size={12} />
            </button>
          </form>
        ) : (
          <div className="u-row u-gap-6 u-wrap">
            {isTrainOnLine && (
              <button
                type="button"
                className="game-btn u-p-5-11 u-fs-10-5"
                title="Pantau posisi di peta"
                onClick={() => {
                  sfx.click();
                  setSelectedTrainId(t.id);
                  setFollowTrainId(t.id);
                  setActivePanel(null);
                }}
              >
                <Eye size={11} /> Pantau
              </button>
            )}
            <button
              type="button"
              className="game-btn u-p-5-11 u-fs-10-5"
              title="Ubah nama rangkaian"
              onClick={() => {
                sfx.click();
                cards.setEditingTrainId(t.id);
                cards.setEditTrainName(t.name);
              }}
            >
              <Pencil size={10.5} /> Ubah Nama
            </button>
            <button
              type="button"
              className="game-btn u-p-5-11 u-fs-10-5"
              title="Buat atau pasang livery"
              onClick={() => {
                sfx.click();
                openLiveryStudio(t.id);
              }}
            >
              <Palette size={10.5} /> Livery
            </button>
            <button
              type="button"
              className={`game-btn${cards.dupTargetId === t.id ? ' primary' : ''} u-p-5-11 u-fs-10-5`}
              aria-expanded={cards.dupTargetId === t.id}
              title="Duplikat susunan rangkaian & livery ini"
              onClick={() => {
                sfx.click();
                if (cards.dupTargetId === t.id) {
                  cards.setDupTargetId(null);
                } else {
                  cards.setDupTargetId(t.id);
                  cards.setDupQty(1);
                }
              }}
            >
              <Copy size={10.5} /> Duplikat
            </button>
          </div>
        )}
      </div>

      {cards.dupTargetId === t.id &&
        (() => {
          const dupCostInfo = getBatchTrainsetBuildCostBreakdown(
            game,
            t.locoSpecId,
            t.carriageSpecIds,
            cards.dupQty,
          );
          const dupHasLocked =
            !isLocoUnlockedByResearch(game, t.locoSpecId) ||
            t.carriageSpecIds.some((cid) => !isCarriageUnlockedByResearch(game, cid));
          const dupCanAfford = game.cash >= dupCostInfo.cashCost;
          return (
            <div
              className="u-row u-between u-gap-8 u-wrap u-p-7-9 u-bg-surface-alt u-r-8"
              style={{ border: '1px solid var(--cobalt)' }}
            >
              <div className="u-row u-gap-6 u-wrap">
                <span className="u-fs-10 u-fw-800 u-c-ink">Duplikat {t.code}</span>
                <div
                  className="u-iflex u-items-center u-gap-2 u-bg-surface u-p-2"
                  style={{ border: '1px solid var(--rule)', borderRadius: 6 }}
                  role="group"
                  aria-label="Jumlah duplikat"
                >
                  <button
                    type="button"
                    className="game-btn u-p-2-5"
                    style={{ minHeight: 22 }}
                    aria-label="Kurangi jumlah duplikat"
                    disabled={cards.dupQty <= 1}
                    onClick={() => {
                      sfx.click();
                      cards.setDupQty((q) => Math.max(1, q - 1));
                    }}
                  >
                    <Minus size={10} />
                  </button>
                  <span className="mono u-text-center u-fs-10-5 u-fw-800" style={{ minWidth: 24 }}>
                    {cards.dupQty}×
                  </span>
                  <button
                    type="button"
                    className="game-btn u-p-2-5"
                    style={{ minHeight: 22 }}
                    aria-label="Tambah jumlah duplikat"
                    disabled={cards.dupQty >= 10}
                    onClick={() => {
                      sfx.click();
                      cards.setDupQty((q) => Math.min(10, q + 1));
                    }}
                  >
                    <Plus size={10} />
                  </button>
                </div>
                <PriceTag
                  amount={dupCostInfo.cashCost}
                  label={dupCostInfo.cashCost === 0 ? 'Rp 0' : undefined}
                  tone={dupCostInfo.cashCost === 0 ? 'free' : 'price'}
                  size="xs"
                />
              </div>
              <div className="u-row u-gap-4">
                <button
                  type="button"
                  className="game-btn primary u-p-4-9 u-fs-10"
                  disabled={dupHasLocked || !dupCanAfford}
                  onClick={() => {
                    const created = duplicateTrainset(t.id, cards.dupQty);
                    if (created) {
                      cards.setDupTargetId(null);
                      cards.setDupQty(1);
                    }
                  }}
                >
                  <Copy size={10} />{' '}
                  {dupHasLocked
                    ? 'Sarana Terkunci'
                    : !dupCanAfford
                      ? 'Kas Kurang'
                      : `Beli Duplikat ${cards.dupQty > 1 ? `${cards.dupQty}×` : ''}`.trim()}
                </button>
                <button
                  type="button"
                  className="game-btn u-p-4-6"
                  aria-label="Tutup duplikat"
                  onClick={() => cards.setDupTargetId(null)}
                >
                  <X size={11} />
                </button>
              </div>
            </div>
          );
        })()}

      <div className="ops-inset fleet-consist">
        <div className="ops-section-heading">
          <h3>Susunan Rangkaian</h3>
          <span className="ops-chip mono">
            {t.carriageSpecIds.length}/{m.maxCarriages} gerbong
          </span>
        </div>
        <div
          className="fleet-consist-track"
          role="group"
          aria-label="Lokomotif dan gerbong sesuai urutan rangkaian"
        >
          {t.carriageSpecIds.map((specId, index) => {
            const carriageName = CARRIAGE_CATALOG[specId]?.name ?? specId;
            return (
              <button
                key={`${specId}-${index}`}
                type="button"
                className="fleet-consist-coach"
                aria-label={`Lepas gerbong ${index + 1}, ${carriageName}, ke Gudang Depo`}
                title={`Lepas ${carriageName} ke Gudang Depo`}
                onClick={() => detachCarriageFromTrainset(t.id, index)}
              >
                <RealTrainUnitSvg
                  kind={m.isElectricEmu && index === 0 ? 'loco' : 'coach'}
                  specId={m.isElectricEmu && index === 0 ? t.locoSpecId : specId}
                  livery={t.livery}
                  title={carriageName}
                  hideBadge
                  view={m.isElectricEmu && index === 0 ? 'side-left' : 'consist'}
                />
                <X className="fleet-consist-remove" size={15} aria-hidden="true" />
              </button>
            );
          })}
          <div className="fleet-consist-loco">
            <RealTrainUnitSvg
              kind="loco"
              specId={t.locoSpecId}
              livery={t.livery}
              title={LOCO_CATALOG[t.locoSpecId]?.name ?? t.locoSpecId}
              hideBadge
              view="consist"
            />
          </div>
          {!t.carriageSpecIds.length && <span className="ops-meta">Belum ada gerbong.</span>}
        </div>

        {!m.isValid && (
          <div className="u-fs-10 u-c-vermilion u-fw-700">
            {m.warnings[0] ?? 'Susunan rangkaian belum memenuhi syarat operasi.'}
          </div>
        )}

        {storedCarriageEntries.length > 0 && (
          <div
            className="u-row u-wrap u-gap-4"
            style={{ paddingTop: 4, borderTop: '1px dashed var(--rule-soft)' }}
          >
            <span className="u-fs-9-5 u-fw-800 u-c-emerald">+ Sambung dari Gudang:</span>
            {storedCarriageEntries
              .filter(([specId]) => Boolean(m.isElectricEmu) === isElectricEmuCarriage(specId))
              .map(([specId, qty]) => {
                const spec = CARRIAGE_CATALOG[specId];
                if (!spec) return null;
                const canFit =
                  t.carriageSpecIds.length < m.maxCarriages &&
                  m.totalWeightTons + spec.weightTons <= m.maxWeightTons;
                return (
                  <button
                    key={specId}
                    type="button"
                    className="game-btn success u-p-2-6 u-fs-9-5"
                    disabled={!canFit}
                    title={
                      canFit
                        ? `Sambung 1× ${spec.name} dari Inventory Depo (Gratis)`
                        : 'Beban lokomotif sudah penuh'
                    }
                    onClick={() => attachCarriageFromInventory(t.id, specId)}
                  >
                    <Plus size={10} /> {spec.code} (×{qty})
                  </button>
                );
              })}
          </div>
        )}

        {storedLocoEntries.length > 0 && (
          <div
            className="u-row u-wrap u-gap-4"
            style={{ paddingTop: 4, borderTop: '1px dashed var(--rule-soft)' }}
          >
            <span className="u-fs-9-5 u-fw-800 u-c-cobalt">Tukar Loko:</span>
            {storedLocoEntries.map(([lSpecId, qty]) => {
              const lSpec = LOCO_CATALOG[lSpecId];
              if (!lSpec || lSpecId === t.locoSpecId) return null;
              const canPull =
                t.carriageSpecIds.length <= lSpec.maxCarriages && m.totalWeightTons <= lSpec.maxWeightTons;
              return (
                <button
                  key={lSpecId}
                  type="button"
                  className="game-btn u-p-2-6 u-fs-9-5"
                  disabled={!canPull}
                  onClick={() => swapTrainsetLocoFromInventory(t.id, lSpecId)}
                >
                  <RefreshCw size={9} /> {lSpec.code} (×{qty})
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
