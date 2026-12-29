import { FlaskConical, Lock, Plus, Trash2 } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isFreightCarriageSpec } from '../../sim/freight';
import { CARRIAGE_CATALOG } from '../../sim/javaData';
import { getResearchNodeRequirementForSpec, isCarriageUnlockedByResearch } from '../../sim/researchTree';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import type { GameState, DepotInventory, LocoSpec } from '../../sim/types';
import type { FleetBuilderState } from './fleetPanelState';

interface BuilderCarriageCatalogProps {
  game: GameState;
  builder: FleetBuilderState;
  livery: 'modern';
  inv: DepotInventory;
  tut2NextTarget: 'loco' | 'k3' | 'p' | 'buy' | null;
  loco: LocoSpec;
}

/** Katalog gerbong yang bisa ditambahkan. */
export function BuilderCarriageCatalog({
  game,
  builder,
  livery,
  inv,
  tut2NextTarget,
  loco,
}: BuilderCarriageCatalogProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  return (
    <div className="game-card">
      <div className="u-row u-between">
        <span className="u-fs-10-5 u-fw-800 u-c-muted">
          {builder.builderMode === 'krl'
            ? 'KERETA MOTOR KRL (PANTOGRAF)'
            : builder.builderMode === 'freight'
              ? 'KATALOG GERBONG BARANG (GD · GB · KKW · KKBW)'
              : 'KATALOG GERBONG (GEN 1 → GEN 3)'}
        </span>
        <div className="u-flex u-gap-5">
          <button
            type="button"
            className="game-btn u-p-4-8 u-fs-10 u-c-violet-ink"
            style={{ borderColor: '#c4b5fd' }}
            onClick={() => setActivePanel('research')}
          >
            <FlaskConical size={11} /> Menu R&amp;D
          </button>
          <button
            type="button"
            className="game-btn u-p-4-8 u-fs-10"
            onClick={() => {
              builder.setCarriages([]);
              builder.setCarriageConfigs([]);
            }}
          >
            <Trash2 size={11} /> Kosongkan
          </button>
        </div>
      </div>
      <div className="fleet-catalog-grid">
        {Object.values(CARRIAGE_CATALOG)
          .filter((c) => {
            if (builder.builderMode === 'krl') {
              return c.role === 'commuter' && (!loco.emuSeriesId || c.emuSeriesId === loco.emuSeriesId);
            }
            if (builder.builderMode === 'freight') {
              return isFreightCarriageSpec(c);
            }
            return c.role !== 'commuter' && !isFreightCarriageSpec(c);
          })
          .map((c) => {
            const countInConsist = builder.carriages.filter((id) => id === c.id).length;
            const invQty = inv.carriages[c.id] ?? 0;
            const unlocked = isCarriageUnlockedByResearch(game, c.id);
            const reqNode = unlocked ? null : getResearchNodeRequirementForSpec('carriage', c.id);
            const isFreightWagon = isFreightCarriageSpec(c);
            const isRedBoxCoach =
              unlocked &&
              ((tut2NextTarget === 'k3' && c.id === 'K3_STD') ||
                (tut2NextTarget === 'p' && (c.id === 'P_POWER' || c.id === 'MP_DINING_POWER')));
            return (
              <button
                key={c.id}
                type="button"
                className={`catalog-coach-card ${countInConsist > 0 ? 'has-units' : ''} ${
                  isRedBoxCoach ? 'tutorial-red-box' : ''
                }`}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  touchAction: 'manipulation',
                  ...(!unlocked ? { opacity: 0.66, borderStyle: 'dashed' } : {}),
                }}
                onClick={() => {
                  sfx.click();
                  if (!unlocked) {
                    setActivePanel('research');
                    return;
                  }
                  if (builder.builderMode === 'krl' && builder.carriages.length >= loco.maxCarriages) {
                    sfx.alert();
                    return;
                  }
                  builder.setCarriages((prev) => [...prev, c.id]);
                  builder.setCarriageConfigs((prev) => [...prev, null]);
                }}
              >
                <div className="catalog-coach-thumb">
                  <RealTrainUnitSvg
                    kind={isFreightWagon ? 'wagon' : 'coach'}
                    specId={c.id}
                    livery={livery}
                    view="side-card"
                    hideBadge
                    title={c.name}
                  />
                  {!unlocked ? (
                    <span
                      className="catalog-count-pill mono u-iflex u-items-center u-gap-3"
                      style={{ background: '#6d28d9' }}
                    >
                      <Lock size={9} /> R&amp;D
                    </span>
                  ) : (
                    countInConsist > 0 && <span className="catalog-count-pill mono">×{countInConsist}</span>
                  )}
                </div>
                <div className="u-row u-w-full u-between u-fw-800 u-fs-11-5">
                  <span>
                    {unlocked ? (
                      <Plus size={11} style={{ verticalAlign: 'middle' }} />
                    ) : (
                      <Lock size={10} style={{ verticalAlign: 'middle' }} />
                    )}{' '}
                    {c.code}
                  </span>
                  {!unlocked ? (
                    <span className="mono u-fs-10 u-c-violet u-fw-800">Riset R&amp;D</span>
                  ) : invQty > 0 ? (
                    <PriceTag label={`Gudang ×${invQty}`} tone="free" size="xs" />
                  ) : (
                    <PriceTag amount={c.purchasePrice} tone="price" size="xs" />
                  )}
                </div>
                <div className="u-fs-10 u-fw-700 u-c-ink u-text-left" style={{ lineHeight: 1.2 }}>
                  {c.name.replace('Kereta ', '')}
                </div>
                <div className="u-fs-10 u-fw-500 u-c-muted u-text-left">
                  {!unlocked
                    ? `Riset: ${reqNode?.title ?? 'R&D'}`
                    : isFreightWagon
                      ? `${c.cargoCapacityTons ?? 0} ton`
                      : c.role === 'commuter'
                        ? `${c.seats + (c.standingCapacity ?? 0)} pax`
                        : c.seats > 0
                          ? `${c.seats} kursi`
                          : c.role === 'dining_power'
                            ? `Restorasi · +${c.powerKw} kW`
                            : c.role === 'power'
                              ? `Pembangkit · +${c.powerKw} kW`
                              : 'Restorasi'}
                </div>
              </button>
            );
          })}
      </div>
    </div>
  );
}
