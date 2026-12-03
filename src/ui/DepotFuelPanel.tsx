import { useState } from 'react';
import { ArrowUpCircle, Fuel, Package, Plus, TrainFront, Wrench, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatTrainServiceLabel, getDepotInventory, getDepotInventoryCount } from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import { SearchableSelect } from './SearchableSelect';

export function DepotFuelPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const buyFuel = useGameStore((s) => s.buyFuel);
  const upgradeFuelTank = useGameStore((s) => s.upgradeFuelTank);
  const upgradeServiceSlots = useGameStore((s) => s.upgradeServiceSlots);
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);
  const buyRollingStockToInventory = useGameStore((s) => s.buyRollingStockToInventory);

  const [tab, setTab] = useState<'fuel' | 'inventory'>('fuel');
  const [targetTrainBySpec, setTargetTrainBySpec] = useState<Record<string, string>>({});

  if (!game) return null;

  const { fuel } = game;
  const pct = Math.round((fuel.currentLiters / Math.max(1, fuel.maxCapacityLiters)) * 100);
  const spaceLeft = Math.max(0, fuel.maxCapacityLiters - fuel.currentLiters);
  const priceStatus =
    fuel.marketPricePerLiter <= 11_200
      ? { label: 'MURAH', color: 'var(--emerald)' }
      : fuel.marketPricePerLiter >= 14_200
        ? { label: 'MAHAL', color: 'var(--vermilion)' }
        : { label: 'NORMAL', color: 'var(--cobalt)' };

  const tankUpgradeCost = fuel.tankLevel * 650_000_000;
  const slotUpgradeCost = fuel.serviceSlotLevel * 850_000_000;
  const trains = Object.values(game.trainsets);
  const activeMaintenance = trains.filter((t) => t.status === 'maintenance');
  const inv = getDepotInventory(game);
  const invCounts = getDepotInventoryCount(game);
  const storedLocos = Object.entries(inv.locomotives).filter(([, qty]) => qty > 0);
  const storedCarriages = Object.entries(inv.carriages).filter(([, qty]) => qty > 0);

  const maxH = Math.max(...fuel.priceHistory, 16_000);
  const minH = Math.min(...fuel.priceHistory, 9_500);

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <Fuel size={16} />
            <span>Depo Solar, Bengkel & Inventory</span>
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          <button
            type="button"
            className={`tab-btn ${tab === 'fuel' ? 'active' : ''}`}
            onClick={() => setTab('fuel')}
          >
            Solar & Bengkel
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'inventory' ? 'active' : ''}`}
            onClick={() => setTab('inventory')}
          >
            Inventory Sarana ({invCounts.total})
          </button>
        </div>

        <div className="panel-body">
          {tab === 'fuel' ? (
            <>
          <div className="game-card highlight">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 800 }}>STOK TANGKI SOLAR DEPO</span>
              <span
                className="mono"
                style={{ fontSize: 14, fontWeight: 800, color: pct < 25 ? 'var(--vermilion)' : 'var(--emerald)' }}
              >
                {pct}%
              </span>
            </div>

            <div className="meter-track" style={{ height: 8 }}>
              <div
                className="meter-fill"
                style={{
                  width: `${pct}%`,
                  background:
                    pct < 20 ? 'var(--vermilion)' : pct < 50 ? 'var(--amber)' : 'var(--emerald)',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span className="mono">
                <strong>{Math.round(fuel.currentLiters).toLocaleString('id-ID')} L</strong> /{' '}
                {fuel.maxCapacityLiters.toLocaleString('id-ID')} L
              </span>
              <span style={{ color: 'var(--muted)', fontSize: 11 }}>Level Tangki {fuel.tankLevel}/6</span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[2_000, 5_000, spaceLeft].map((amt, idx) => {
                const buyAmt = Math.min(amt, spaceLeft);
                const cost = buyAmt * fuel.marketPricePerLiter;
                const label = idx === 2 ? 'Penuhkan' : `+${(amt / 1000).toFixed(0)}k L`;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`game-btn ${idx === 2 ? 'primary' : ''} ${
                      game.tutorialStep === 5 && idx === 2 ? 'tutorial-highlight' : ''
                    }`}
                    style={{ flex: 1 }}
                    disabled={buyAmt <= 0 || game.cash < cost}
                    onClick={() => {
                      const wasStep5 = game.tutorialStep === 5;
                      buyFuel(buyAmt);
                      if (wasStep5) setActivePanel(null);
                    }}
                  >
                    {label} ({formatRupiahCompact(cost)})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="game-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 800 }}>HARGA SOLAR INDUSTRI</span>
              <span className="mono" style={{ fontSize: 15, fontWeight: 800, color: priceStatus.color }}>
                {formatRupiahExact(fuel.marketPricePerLiter)}/L
              </span>
            </div>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: priceStatus.color }}>
              {priceStatus.label}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: 3,
                height: 52,
                padding: '6px 4px 2px',
                background: 'var(--paper)',
                border: '1px solid var(--rule-soft)',
              }}
            >
              {fuel.priceHistory.map((p, idx) => {
                const hPct = Math.max(15, ((p - minH) / Math.max(500, maxH - minH)) * 100);
                return (
                  <div
                    key={idx}
                    style={{
                      flex: 1,
                      height: `${hPct}%`,
                      background:
                        p <= 11_200
                          ? 'var(--emerald)'
                          : p >= 14_200
                            ? 'var(--vermilion)'
                            : 'var(--cobalt)',
                      opacity: idx === fuel.priceHistory.length - 1 ? 1 : 0.55,
                    }}
                  />
                );
              })}
            </div>

            <button
              type="button"
              className="game-btn success"
              disabled={fuel.tankLevel >= 6 || game.cash < tankUpgradeCost}
              onClick={upgradeFuelTank}
            >
              <ArrowUpCircle size={13} />
              {fuel.tankLevel >= 6
                ? 'Kapasitas Tangki Maksimal'
                : `Upgrade +15k L Tangki (${formatRupiahCompact(tankUpgradeCost)})`}
            </button>
          </div>

          <div className="game-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                <Wrench size={14} color="var(--cobalt)" />
                <span>
                  BENGKEL SERVIS ({activeMaintenance.length}/{fuel.serviceSlots} SLOT)
                </span>
              </div>
              <button
                type="button"
                className="game-btn"
                style={{ padding: '5px 9px', fontSize: 10.5 }}
                disabled={fuel.serviceSlotLevel >= 5 || game.cash < slotUpgradeCost}
                onClick={upgradeServiceSlots}
              >
                <ArrowUpCircle size={12} />
                {fuel.serviceSlotLevel >= 5 ? 'Maks' : `+1 Slot (${formatRupiahCompact(slotUpgradeCost)})`}
              </button>
            </div>
            {activeMaintenance.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                Bengkel kosong
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {activeMaintenance.map((t) => (
                  <div
                    key={t.id}
                    className="badge-tag"
                    style={{ background: 'var(--amber-soft)', color: 'var(--amber)', border: '1px solid var(--amber)' }}
                  >
                    🔧 {t.name} — ~{Math.max(1, Math.ceil(t.timerSimSec / 60))} mnt sim
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="game-card highlight">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                    <Package size={15} color="var(--cobalt)" />
                    <span>GUDANG SARANA DEPO</span>
                  </div>
                  <span className="badge-tag mono" style={{ background: 'var(--cobalt)', color: '#fff' }}>
                    {invCounts.locos} Loko • {invCounts.carriages} Gerbong
                  </span>
                </div>
                <button
                  type="button"
                  className="game-btn primary"
                  style={{ alignSelf: 'flex-start', padding: '7px 12px', fontSize: 11 }}
                  onClick={() => {
                    sfx.click();
                    setActivePanel('fleet');
                  }}
                >
                  <TrainFront size={13} /> Armada
                </button>
              </div>

              <div className="game-card">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                  LOKOMOTIF DI DEPO ({invCounts.locos} UNIT)
                </div>
                {storedLocos.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Kosong
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {storedLocos.map(([specId, qty]) => {
                      const spec = LOCO_CATALOG[specId];
                      if (!spec) return null;
                      return (
                        <div
                          key={specId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '8px 10px',
                            background: 'var(--paper)',
                            border: '1px solid var(--rule-soft)',
                          }}
                        >
                          <div className="catalog-unit-thumb">
                            <RealTrainUnitSvg kind="loco" specId={specId} livery="modern" compact hideBadge />
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <strong style={{ fontSize: 12 }}>{spec.code}</strong>
                              <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                                ×{qty}
                              </span>
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                              Maks {spec.maxSpeedKmh} km/j • Tangki {spec.fuelTankCapacityL.toLocaleString('id-ID')} L
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="game-card">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                  GERBONG / KERETA DI DEPO ({invCounts.carriages} UNIT)
                </div>
                {storedCarriages.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Kosong
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {storedCarriages.map(([specId, qty]) => {
                      const spec = CARRIAGE_CATALOG[specId];
                      if (!spec) return null;
                      const targetId = targetTrainBySpec[specId] || trains[0]?.id || '';
                      return (
                        <div
                          key={specId}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            padding: '8px 10px',
                            background: 'var(--paper)',
                            border: '1px solid var(--rule-soft)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div className="catalog-unit-thumb">
                              <RealTrainUnitSvg kind="coach" specId={specId} livery="modern" compact hideBadge />
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <strong style={{ fontSize: 12 }}>{spec.code} — {spec.name}</strong>
                                <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                                  ×{qty}
                                </span>
                              </div>
                              <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                                {spec.seats > 0 ? `${spec.seats} kursi` : spec.role === 'power' ? '+380 kW AC' : 'Kereta Makan'} • {spec.weightTons}t
                              </div>
                            </div>
                          </div>

                          {trains.length > 0 && (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <SearchableSelect
                                style={{ flex: 1 }}
                                value={targetId}
                                searchPlaceholder="Cari rangkaian tujuan..."
                                options={trains.map((tr) => ({
                                  value: tr.id,
                                  label: formatTrainServiceLabel(game, tr),
                                  sublabel: `${tr.carriageSpecIds.length}/${LOCO_CATALOG[tr.locoSpecId]?.maxCarriages ?? 8} kereta`,
                                }))}
                                onChange={(val) =>
                                  setTargetTrainBySpec((prev) => ({ ...prev, [specId]: val }))
                                }
                              />
                              <button
                                type="button"
                                className="game-btn success"
                                style={{ padding: '5px 10px', fontSize: 10.5, flexShrink: 0 }}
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
                )}
              </div>

              <div className="game-card">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                  BELI SARANA CADANGAN KE DEPO
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {Object.values(LOCO_CATALOG).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className="game-btn"
                      style={{ justifyContent: 'space-between', fontSize: 10, padding: '7px 8px' }}
                      disabled={game.cash < l.purchasePrice}
                      onClick={() => buyRollingStockToInventory('loco', l.id)}
                    >
                      <span>+ {l.code}</span>
                      <strong className="mono" style={{ color: 'var(--emerald)' }}>
                        {formatRupiahCompact(l.purchasePrice)}
                      </strong>
                    </button>
                  ))}
                  {Object.values(CARRIAGE_CATALOG).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="game-btn"
                      style={{ justifyContent: 'space-between', fontSize: 10, padding: '7px 8px' }}
                      disabled={game.cash < c.purchasePrice}
                      onClick={() => buyRollingStockToInventory('carriage', c.id)}
                    >
                      <span>+ {c.code}</span>
                      <strong className="mono" style={{ color: 'var(--emerald)' }}>
                        {formatRupiahCompact(c.purchasePrice)}
                      </strong>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
