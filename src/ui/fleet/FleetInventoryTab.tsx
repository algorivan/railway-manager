import { Package, Plus, Route as RouteIcon, TrainFront } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isElectricEmuTrain } from '../../sim/economy';
import { formatTrainServiceLabel } from '../../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import { useGameStore } from '../../store/useGameStore';
import { DataChips } from '../Chips';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import { SearchableSelect } from '../SearchableSelect';
import { StandaloneStockCatalog } from '../StandaloneStockCatalog';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, Trainset } from '../../sim/types';
import type { FleetBuilderState, FleetCardState } from './fleetPanelState';

interface FleetInventoryTabProps {
  game: GameState;
  builder: FleetBuilderState;
  setTab: Dispatch<SetStateAction<'list' | 'inventory' | 'builder'>>;
  cards: FleetCardState;
  attachTargetBySpec: Record<string, string>;
  setAttachTargetBySpec: Dispatch<SetStateAction<Record<string, string>>>;
  setFleetFilter: Dispatch<
    SetStateAction<'depot' | 'krl' | 'rescue' | 'all' | 'operating' | 'idle_rotation' | 'alert'>
  >;
  livery: 'modern';
  trains: Trainset[];
  invCounts: { locos: number; carriages: number; total: number };
  storedLocoEntries: [string, number][];
  storedCarriageEntries: [string, number][];
}

/** Tab Gudang: rangkaian parkir, lokomotif, dan gerbong tersimpan. */
export function FleetInventoryTab({
  game,
  builder,
  setTab,
  cards,
  attachTargetBySpec,
  setAttachTargetBySpec,
  setFleetFilter,
  livery,
  trains,
  invCounts,
  storedLocoEntries,
  storedCarriageEntries,
}: FleetInventoryTabProps) {
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);
  const disbandTrainsetToInventory = useGameStore((s) => s.disbandTrainsetToInventory);

  return (
    <div className="u-col" style={{ gap: 12 }}>
      <div className="game-card highlight">
        <div className="u-row u-between u-gap-8">
          <div className="u-row u-gap-6 u-fs-12 u-fw-800">
            <Package size={15} color="var(--cobalt)" />
            <span>GUDANG SARANA DEPO</span>
          </div>
          <span className="badge-tag mono u-bg-cobalt u-c-white">
            {invCounts.locos} Loko • {invCounts.carriages} Gerbong
          </span>
        </div>
        {invCounts.total > 0 && (
          <button
            type="button"
            className="game-btn primary u-p-7-12 u-fs-11"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              sfx.click();
              if (storedLocoEntries[0]) builder.setLocoId(storedLocoEntries[0][0]);
              const prefillCars: string[] = [];
              for (const [cid, qty] of storedCarriageEntries) {
                for (let i = 0; i < Math.min(qty, 6 - prefillCars.length); i++) {
                  prefillCars.push(cid);
                }
              }
              if (prefillCars.length > 0) {
                builder.setCarriages(prefillCars);
                builder.setCarriageConfigs([]);
              }
              setTab('builder');
            }}
          >
            <TrainFront size={13} /> Rakit dari Gudang
          </button>
        )}
      </div>

      {/* Parked Complete Trainsets Ready in Depo (including KRL & KA after route deletion) */}
      {(() => {
        const parkedUnassigned = trains.filter((tr) => !tr.routeId && tr.status === 'parked');
        if (parkedUnassigned.length === 0) return null;
        return (
          <div className="game-card">
            <div className="u-row u-between u-gap-8">
              <div className="u-fs-11 u-fw-800 u-c-cobalt">
                RANGKAIAN UTUH PARKIR DI DEPO ({parkedUnassigned.length})
              </div>
              <span className="u-fs-10 u-c-muted">Siap ditugaskan ulang atau dibongkar ke stok satuan</span>
            </div>
            <div className="u-col u-gap-6">
              {parkedUnassigned.map((tr) => {
                const lSpec = LOCO_CATALOG[tr.locoSpecId];
                const isKrl = isElectricEmuTrain(tr);
                const depId = tr.stablingDepotStationId ?? tr.lastStationId;
                const depCode = game.stations[depId]?.code ?? depId;
                const unitTotal = isKrl ? tr.carriageSpecIds.length + 1 : tr.carriageSpecIds.length;
                return (
                  <div
                    className="u-row u-between u-gap-8 u-p-7-10 u-bg-paper u-wrap"
                    key={tr.id}
                    style={{ border: '1px solid var(--rule-soft)' }}
                  >
                    <div className="u-min-w-0 u-flex-1">
                      <div className="u-row u-gap-6 u-wrap">
                        <strong className="u-fs-12">{tr.name}</strong>
                        <span
                          className="badge-tag mono u-c-white"
                          style={{ background: isKrl ? '#0369a1' : 'var(--ink)' }}
                        >
                          {isKrl ? `KRL SF${unitTotal}` : `${lSpec?.code ?? tr.locoSpecId} + ${unitTotal}K`}
                        </span>
                        <span className="mono u-fs-10 u-c-muted">Depo {depCode}</span>
                      </div>
                    </div>
                    <div className="u-flex u-gap-5 u-shrink-0">
                      <button
                        type="button"
                        className="game-btn primary u-p-4-9 u-fs-10"
                        onClick={() => {
                          sfx.click();
                          setFleetFilter('all');
                          setTab('list');
                          cards.setExpandedTrainId(tr.id);
                          cards.setExpandedMode('assign');
                        }}
                      >
                        <RouteIcon size={11} /> Tugaskan
                      </button>
                      <button
                        type="button"
                        className="game-btn u-p-4-8 u-fs-10"
                        title="Bongkar rangkaian utuh ini menjadi lokomotif & kereta satuan di Gudang"
                        onClick={() => {
                          sfx.click();
                          disbandTrainsetToInventory(tr.id);
                        }}
                      >
                        <Package size={11} /> Bongkar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Stored Locomotives */}
      <div className="game-card">
        <div className="u-fs-11 u-fw-800 u-c-muted">LOKOMOTIF ({invCounts.locos})</div>
        {storedLocoEntries.length === 0 ? (
          <div className="u-fs-11-5 u-c-muted">Kosong</div>
        ) : (
          <div className="u-col u-gap-7">
            {storedLocoEntries.map(([lSpecId, qty]) => {
              const lSpec = LOCO_CATALOG[lSpecId];
              if (!lSpec) return null;
              return (
                <div
                  className="u-row u-gap-10 u-p-8-10 u-bg-paper"
                  key={lSpecId}
                  style={{ border: '1px solid var(--rule-soft)' }}
                >
                  <div className="catalog-unit-thumb">
                    <RealTrainUnitSvg
                      kind="loco"
                      specId={lSpecId}
                      livery={livery}
                      view="side-card"
                      hideBadge
                    />
                  </div>
                  <div className="u-flex-1 u-min-w-0">
                    <div className="u-row u-gap-6">
                      <strong className="u-fs-12-5">{lSpec.code}</strong>
                      <span className="badge-tag mono u-bg-emerald u-c-white">Stok ×{qty}</span>
                    </div>
                    <div className="u-fs-10 u-c-muted">
                      Maks {lSpec.maxSpeedKmh} km/j • Tarik {lSpec.maxCarriages} kereta • Tangki{' '}
                      {lSpec.fuelTankCapacityL.toLocaleString('id-ID')} L
                    </div>
                  </div>
                  <button
                    type="button"
                    className="game-btn primary u-p-5-9 u-fs-10"
                    onClick={() => {
                      sfx.click();
                      builder.setLocoId(lSpecId);
                      setTab('builder');
                    }}
                  >
                    Pakai Rakit
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Stored Carriages */}
      <div className="game-card">
        <div className="u-fs-11 u-fw-800 u-c-muted">GERBONG ({invCounts.carriages})</div>
        {storedCarriageEntries.length === 0 ? (
          <div className="u-fs-11-5 u-c-muted">Kosong</div>
        ) : (
          <div className="u-col u-gap-8">
            {storedCarriageEntries.map(([cSpecId, qty]) => {
              const cSpec = CARRIAGE_CATALOG[cSpecId];
              if (!cSpec) return null;
              const targetId = attachTargetBySpec[cSpecId] || trains[0]?.id || '';
              return (
                <div
                  className="u-col u-gap-6 u-p-9-10 u-bg-paper"
                  key={cSpecId}
                  style={{ border: '1px solid var(--rule-soft)' }}
                >
                  <div className="u-row u-gap-10">
                    <div className="catalog-unit-thumb">
                      <RealTrainUnitSvg
                        kind="coach"
                        specId={cSpecId}
                        livery={livery}
                        view="side-card"
                        hideBadge
                      />
                    </div>
                    <div className="u-flex-1 u-min-w-0">
                      <div className="u-row u-gap-6">
                        <DataChips items={[cSpec.code]} />
                        <strong className="u-fs-12">{cSpec.name}</strong>
                        <span className="badge-tag mono u-bg-emerald u-c-white">Stok ×{qty}</span>
                      </div>
                      <div className="u-fs-10 u-c-muted">
                        {cSpec.seats > 0
                          ? `${cSpec.seats} kursi`
                          : cSpec.role === 'dining_power'
                            ? `+${cSpec.powerKw} kW AC + Restorasi`
                            : cSpec.role === 'power'
                              ? `+${cSpec.powerKw} kW AC`
                              : 'Kereta Makan'}{' '}
                        • {cSpec.weightTons} ton
                      </div>
                    </div>
                  </div>

                  {trains.length > 0 && (
                    <div className="u-flex u-gap-6">
                      <SearchableSelect
                        style={{ flex: 1 }}
                        value={targetId}
                        searchPlaceholder="Cari rangkaian tujuan..."
                        options={trains.map((tr) => ({
                          value: tr.id,
                          label: formatTrainServiceLabel(game, tr),
                          sublabel: `${tr.carriageSpecIds.length}/${LOCO_CATALOG[tr.locoSpecId]?.maxCarriages ?? 8} kereta`,
                        }))}
                        onChange={(val) => setAttachTargetBySpec((prev) => ({ ...prev, [cSpecId]: val }))}
                      />
                      <button
                        type="button"
                        className="game-btn success u-p-5-10 u-fs-10-5 u-shrink-0"
                        disabled={!targetId}
                        onClick={() => attachCarriageFromInventory(targetId, cSpecId)}
                      >
                        <Plus size={11} /> Sambung
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Buy Standalone Spare Units into Inventory (Visual + Categorized) */}
      <StandaloneStockCatalog game={game} livery={livery} />
    </div>
  );
}
