import { Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { formatTrainServiceLabel, getDepotInventory } from '../../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import { useGameStore } from '../../store/useGameStore';
import { DataChips } from '../Chips';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import { SearchableSelect } from '../SearchableSelect';
import { StandaloneStockCatalog } from '../StandaloneStockCatalog';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, Trainset } from '../../sim/types';

interface DepotInventoryTabProps {
  game: GameState;
  targetTrainBySpec: Record<string, string>;
  setTargetTrainBySpec: Dispatch<SetStateAction<Record<string, string>>>;
  trains: Trainset[];
  invCounts: { locos: number; carriages: number; total: number };
}

/** Tab Gudang: lokomotif dan gerbong yang belum dipasang. */
export function DepotInventoryTab({
  game,
  targetTrainBySpec,
  setTargetTrainBySpec,
  trains,
  invCounts,
}: DepotInventoryTabProps) {
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);
  const inv = getDepotInventory(game);
  const storedLocos = Object.entries(inv.locomotives).filter(([, qty]) => qty > 0);
  const storedCarriages = Object.entries(inv.carriages).filter(([, qty]) => qty > 0);

  return (
    <div className="u-col u-gap-10">
      <div className="game-card highlight">
        <div className="u-row u-between u-gap-8">
          <span className="u-fs-12 u-fw-800">
            GUDANG SARANA ({invCounts.locos} Loko · {invCounts.carriages} Kereta)
          </span>
          <button
            type="button"
            className="fleet-rakit-btn"
            onClick={() => {
              sfx.click();
              openFleetAssembly();
            }}
          >
            <Plus size={13} /> Rakit Armada
          </button>
        </div>
      </div>

      {storedLocos.length > 0 && (
        <div className="game-card">
          <div className="u-fs-11 u-fw-800 u-c-muted">LOKOMOTIF DI GUDANG ({invCounts.locos})</div>
          <div className="u-col u-gap-6">
            {storedLocos.map(([specId, qty]) => {
              const spec = LOCO_CATALOG[specId];
              if (!spec) return null;
              return (
                <div
                  className="u-row u-gap-10 u-p-7-9 u-bg-paper u-r-8"
                  key={specId}
                  style={{ border: '1px solid var(--rule-soft)' }}
                >
                  <div className="catalog-unit-thumb">
                    <RealTrainUnitSvg
                      kind="loco"
                      specId={specId}
                      livery="modern"
                      view="side-card"
                      hideBadge
                    />
                  </div>
                  <div className="u-flex-1">
                    <div className="u-row u-gap-6">
                      <strong className="u-fs-12">{spec.code}</strong>
                      <span className="badge-tag mono u-bg-emerald u-c-white">×{qty}</span>
                    </div>
                    <div className="u-fs-10 u-c-muted">
                      {spec.maxSpeedKmh} km/j · {spec.fuelTankCapacityL.toLocaleString('id-ID')} L
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {storedCarriages.length > 0 && (
        <div className="game-card">
          <div className="u-fs-11 u-fw-800 u-c-muted">KERETA DI GUDANG ({invCounts.carriages})</div>
          <div className="u-col u-gap-7">
            {storedCarriages.map(([specId, qty]) => {
              const spec = CARRIAGE_CATALOG[specId];
              if (!spec) return null;
              const targetId = targetTrainBySpec[specId] || trains[0]?.id || '';
              return (
                <div
                  className="u-col u-gap-6 u-p-7-9 u-bg-paper u-r-8"
                  key={specId}
                  style={{ border: '1px solid var(--rule-soft)' }}
                >
                  <div className="u-row u-gap-10">
                    <div className="catalog-unit-thumb">
                      <RealTrainUnitSvg
                        kind="coach"
                        specId={specId}
                        livery="modern"
                        view="side-card"
                        hideBadge
                      />
                    </div>
                    <div className="u-flex-1">
                      <div className="u-row u-gap-6">
                        <DataChips items={[spec.code]} />
                        <strong className="u-fs-11-5">{spec.name}</strong>
                        <span className="badge-tag mono u-bg-emerald u-c-white">×{qty}</span>
                      </div>
                      <div className="u-fs-10 u-c-muted">
                        {spec.seats > 0
                          ? `${spec.seats} kursi`
                          : spec.role === 'dining_power'
                            ? `+${spec.powerKw} kW + Restorasi`
                            : spec.role === 'power'
                              ? `+${spec.powerKw} kW`
                              : 'Kereta Makan'}{' '}
                        · {spec.weightTons}t
                      </div>
                    </div>
                  </div>

                  {trains.length > 0 && (
                    <div className="u-flex u-gap-6">
                      <SearchableSelect
                        style={{ flex: 1 }}
                        value={targetId}
                        searchPlaceholder="Pilih rangkaian..."
                        options={trains.map((tr) => ({
                          value: tr.id,
                          label: formatTrainServiceLabel(game, tr),
                          sublabel: `${tr.carriageSpecIds.length}/${LOCO_CATALOG[tr.locoSpecId]?.maxCarriages ?? 8} kereta`,
                        }))}
                        onChange={(val) => setTargetTrainBySpec((prev) => ({ ...prev, [specId]: val }))}
                      />
                      <button
                        type="button"
                        className="game-btn success u-p-5-10 u-fs-10-5 u-shrink-0"
                        disabled={!targetId}
                        onClick={() => attachCarriageFromInventory(targetId, specId)}
                      >
                        <Plus size={11} /> Sambung
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <StandaloneStockCatalog game={game} />
    </div>
  );
}
