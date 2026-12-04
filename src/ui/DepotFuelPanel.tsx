import { useState } from 'react';
import {
  ArrowUpCircle,
  Fuel,
  LifeBuoy,
  Package,
  Plus,
  TrainFront,
  Wrench,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  RESCUE_UNIT_PURCHASE_COST,
  estimateRescueDispatch,
  formatTrainServiceLabel,
  getDepotInventory,
  getDepotInventoryCount,
  getEligibleRescueDepotStations,
} from '../sim/engine';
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
  const scheduleBulkMaintenance = useGameStore((s) => s.scheduleBulkMaintenance);
  const buyRescueUnit = useGameStore((s) => s.buyRescueUnit);
  const relocateRescueUnit = useGameStore((s) => s.relocateRescueUnit);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const deployLocoToStationDepot = useGameStore((s) => s.deployLocoToStationDepot);
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);
  const buyRollingStockToInventory = useGameStore((s) => s.buyRollingStockToInventory);

  const [tab, setTab] = useState<'fuel' | 'inventory'>('fuel');
  const [fuelRedStep, setFuelRedStep] = useState<1 | 2>(1);
  const [targetTrainBySpec, setTargetTrainBySpec] = useState<Record<string, string>>({});
  const [newRescueDepotId, setNewRescueDepotId] = useState('');
  const [deployStationId, setDeployStationId] = useState('');
  const [deployLocoId, setDeployLocoId] = useState('BB304');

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
  const queuedMaintenance = trains.filter((t) => t.pendingTransition?.kind === 'maintenance');
  const critWearTrains = trains.filter(
    (t) =>
      t.condition < 25 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const worn50Trains = trains.filter(
    (t) =>
      t.condition <= 50 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const worn80Trains = trains.filter(
    (t) =>
      t.condition <= 80 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const brokenTrains = trains.filter((t) => t.status === 'breakdown');
  const rescueUnits = Object.values(game.rescueUnits ?? {});
  const eligibleRescueDepots = getEligibleRescueDepotStations(game);
  const selectedRescueDepotId =
    newRescueDepotId && eligibleRescueDepots.some((s) => s.id === newRescueDepotId)
      ? newRescueDepotId
      : (eligibleRescueDepots[0]?.id ?? '');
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
          {game.tutorialStep === 5 && (
            <div className="tutorial-red-guide-bar">
              <span>
                <strong>Panduan Isi BBM {fuelRedStep}/2:</strong>{' '}
                {fuelRedStep === 1
                  ? '1. Pantau grafik Harga Solar Industri di bawah (hijau = murah, merah = mahal)'
                  : '2. Klik tombol Penuhkan (kotak merah) untuk mengisi tangki solar depo!'}
              </span>
              <button
                type="button"
                className="game-btn primary"
                style={{ padding: '2px 8px', fontSize: 9.5, flexShrink: 0 }}
                onClick={() => {
                  sfx.click();
                  setFuelRedStep((s) => (s === 1 ? 2 : 1));
                }}
              >
                {fuelRedStep === 1 ? 'Lanjut →' : '← Harga'}
              </button>
            </div>
          )}

          <div className={`game-card highlight${game.tutorialStep === 5 && fuelRedStep === 2 ? ' tutorial-red-box' : ''}`}>
            {game.tutorialStep === 5 && fuelRedStep === 2 && (
              <span className="tutorial-red-tag">2. Isi Tangki Solar Depo</span>
            )}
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
                      game.tutorialStep === 5 && idx === 2 ? 'tutorial-red-box' : ''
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

          <div className={`game-card${game.tutorialStep === 5 && fuelRedStep === 1 ? ' tutorial-red-box' : ''}`}>
            {game.tutorialStep === 5 && fuelRedStep === 1 && (
              <span className="tutorial-red-tag">1. Pantau Grafik Harga Solar</span>
            )}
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

            {/* Bulk Repair Schedule after Terminus Arrival */}
            <div style={{ paddingTop: 6, borderTop: '1px dashed var(--rule-soft)', display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5 }}>
                <strong style={{ color: 'var(--ink)' }}>JADWAL SERVIS MASSAL (STASIUN AKHIR)</strong>
                {queuedMaintenance.length > 0 && (
                  <span className="mono" style={{ color: 'var(--cobalt)', fontWeight: 800 }}>
                    {queuedMaintenance.length} terjadwal
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`game-btn${critWearTrains.length > 0 ? ' danger' : ''}`}
                  style={{ flex: 1, fontSize: 10.5, padding: '5px 7px' }}
                  disabled={critWearTrains.length === 0}
                  onClick={() => scheduleBulkMaintenance({ maxConditionPct: 24.99 })}
                >
                  Kritis &lt;25% ({critWearTrains.length})
                </button>
                <button
                  type="button"
                  className="game-btn"
                  style={{ flex: 1, fontSize: 10.5, padding: '5px 7px' }}
                  disabled={worn50Trains.length === 0}
                  onClick={() => scheduleBulkMaintenance({ maxConditionPct: 50 })}
                >
                  Wear ≤50% ({worn50Trains.length})
                </button>
                <button
                  type="button"
                  className="game-btn"
                  style={{ flex: 1, fontSize: 10.5, padding: '5px 7px' }}
                  disabled={worn80Trains.length === 0}
                  onClick={() => scheduleBulkMaintenance({ maxConditionPct: 80 })}
                >
                  Semua ≤80% ({worn80Trains.length})
                </button>
              </div>
            </div>
          </div>

          {/* Kereta Penolong (NR) & Penempatan Depo Stasiun Besar */}
          <div className="game-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                <LifeBuoy size={14} color="var(--amber)" />
                <span>KERETA PENOLONG (NR · {rescueUnits.length} UNIT)</span>
              </div>
              <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                {eligibleRescueDepots.length} Depo Stasiun Besar
              </span>
            </div>

            {brokenTrains.length > 0 && (
              <div style={{ display: 'grid', gap: 5 }}>
                {brokenTrains.map((bt) => {
                  const est = estimateRescueDispatch(game, bt.id);
                  const assignedRu = bt.assignedRescueUnitId
                    ? game.rescueUnits?.[bt.assignedRescueUnitId]
                    : null;
                  return (
                    <div
                      key={bt.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        background: 'var(--vermilion-soft)',
                        border: '1px solid var(--vermilion)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ fontSize: 11, color: 'var(--vermilion)' }}>
                          ⚠ {bt.name} MOGOK ({Math.round(bt.delayMin ?? 0)} mnt)
                        </strong>
                        <div className="mono" style={{ fontSize: 9.5, color: 'var(--ink)' }}>
                          {assignedRu
                            ? `${assignedRu.code}: ${assignedRu.status === 'recovering' ? 'Sedang evakuasi' : 'Menuju lokasi'}`
                            : est
                              ? `Terdekat: ${est.rescueUnit.code} (${game.stations[est.rescueUnit.homeDepotStationId]?.code}) · ${Math.round(est.distanceKm)} km · ~${est.etaMin}m`
                              : 'Tidak ada NR siaga'}
                        </div>
                      </div>
                      {!assignedRu && est && (
                        <button
                          type="button"
                          className="game-btn primary"
                          style={{ padding: '4px 8px', fontSize: 10, flexShrink: 0 }}
                          disabled={game.cash < est.dispatchFee}
                          onClick={() => dispatchRescueUnit(bt.id)}
                        >
                          Kirim {est.rescueUnit.code} ({formatRupiahCompact(est.dispatchFee)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'grid', gap: 6 }}>
              {rescueUnits.map((ru) => {
                const homeSt = game.stations[ru.homeDepotStationId];
                const curSt = game.stations[ru.currentStationId];
                const statusLabel =
                  ru.status === 'standby'
                    ? 'SIAGA'
                    : ru.status === 'en_route'
                      ? 'MENUJU LOKASI'
                      : ru.status === 'recovering'
                        ? 'EVAKUASI'
                        : 'KEMBALI DEPO';
                return (
                  <div
                    key={ru.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 8px',
                      background: 'var(--paper)',
                      border: '1px solid var(--rule-soft)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                        <strong className="mono">{ru.code}</strong>
                        <span
                          className="mono"
                          style={{
                            fontSize: 9,
                            fontWeight: 800,
                            padding: '1px 5px',
                            background: ru.status === 'standby' ? 'rgba(15,118,110,0.12)' : 'var(--amber-soft)',
                            color: ru.status === 'standby' ? '#0f766e' : 'var(--amber)',
                          }}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                        Depo {homeSt?.name ?? ru.homeDepotStationId} ({homeSt?.code ?? ru.homeDepotStationId})
                        {ru.status !== 'standby' ? ` · di ${curSt?.code ?? ru.currentStationId}` : ''}
                        {ru.rescuesCompleted > 0 ? ` · ${ru.rescuesCompleted}× evakuasi` : ''}
                      </div>
                    </div>
                    {ru.status === 'standby' && eligibleRescueDepots.length > 1 && (
                      <SearchableSelect
                        style={{ minWidth: 142, maxWidth: 165 }}
                        value={ru.homeDepotStationId}
                        searchPlaceholder="Cari depo stasiun besar..."
                        options={eligibleRescueDepots.map((st) => ({
                          value: st.id,
                          label: `Depo ${st.code}`,
                          sublabel: st.name,
                        }))}
                        onChange={(val) => relocateRescueUnit(ru.id, val)}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {eligibleRescueDepots.length > 0 && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingTop: 4 }}>
                <SearchableSelect
                  style={{ flex: 1, minWidth: 0 }}
                  value={selectedRescueDepotId}
                  searchPlaceholder="Cari depo stasiun besar..."
                  options={eligibleRescueDepots.map((st) => ({
                    value: st.id,
                    label: `Depo ${st.code}`,
                    sublabel: st.name,
                  }))}
                  onChange={(val) => setNewRescueDepotId(val)}
                />
                <button
                  type="button"
                  className="game-btn primary"
                  style={{ flexShrink: 0, fontSize: 10.5, padding: '6px 9px' }}
                  disabled={!selectedRescueDepotId || game.cash < RESCUE_UNIT_PURCHASE_COST}
                  onClick={() => buyRescueUnit(selectedRescueDepotId)}
                >
                  <Plus size={11} /> Beli NR ({formatRupiahCompact(RESCUE_UNIT_PURCHASE_COST)})
                </button>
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
                                {spec.seats > 0
                                  ? `${spec.seats} kursi`
                                  : spec.role === 'dining_power'
                                    ? `+${spec.powerKw} kW AC + Restorasi`
                                    : spec.role === 'power'
                                      ? `+${spec.powerKw} kW AC`
                                      : 'Kereta Makan'}{' '}
                                • {spec.weightTons}t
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

              {/* Penempatan Lokomotif Stasiun (BB 304 Tahan Banjir & Cadangan Ganti Loko Tujuan Akhir) */}
              {(() => {
                const unlockedSts = Object.values(game.stations).filter((s) => s.unlocked);
                const effDeploySt = deployStationId || unlockedSts[0]?.id || 'GMR';
                const repairJobs = game.locoRepairQueue ?? [];
                const activeHazards = Object.values(game.trackHazards ?? {}).filter((h) => !h.resolved);
                const stationedEntries = Object.entries(game.stationLocoDepots ?? {}).flatMap(
                  ([stId, map]) =>
                    Object.entries(map)
                      .filter(([, qty]) => qty > 0)
                      .map(([lid, qty]) => ({ stId, lid, qty }))
                );
                return (
                  <>
                    {activeHazards.length > 0 && (
                      <div className="game-card" style={{ borderColor: 'var(--vermilion)', background: 'var(--vermilion-soft)', gap: 6 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--vermilion)' }}>
                          HAMBATAN JALUR AKTIF ({activeHazards.length})
                        </div>
                        {activeHazards.map((hz) => (
                          <div
                            key={hz.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '6px 8px',
                              borderRadius: 10,
                              background: '#ffffff',
                            }}
                          >
                            <div style={{ fontSize: 10.5 }}>
                              <strong>{hz.title}</strong>
                              <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                Sisa {Math.max(1, Math.ceil(hz.remainingWorkSimSec / 3600))}j · {hz.assignedRescueIds.length} NR aktif
                              </div>
                            </div>
                            {!hz.autoClearAtSimSec && (
                              <button
                                type="button"
                                className="game-btn primary"
                                style={{ padding: '4px 8px', fontSize: 10 }}
                                onClick={() => dispatchRescueToHazard(hz.id)}
                              >
                                + Kirim NR
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="game-card" style={{ gap: 7 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--cobalt)' }}>
                        DEPO LOKOMOTIF STASIUN (GANTI LOKO &amp; BB BANJIR)
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <SearchableSelect
                          value={deployLocoId}
                          searchPlaceholder="Pilih lokomotif..."
                          options={Object.values(LOCO_CATALOG).map((l) => ({
                            value: l.id,
                            label: l.code,
                            sublabel: l.floodCapable ? 'Tahan Banjir' : formatRupiahCompact(l.purchasePrice),
                          }))}
                          onChange={setDeployLocoId}
                        />
                        <SearchableSelect
                          value={effDeploySt}
                          searchPlaceholder="Pilih stasiun..."
                          options={unlockedSts.map((s) => ({
                            value: s.id,
                            label: `${s.name} (${s.code})`,
                          }))}
                          onChange={setDeployStationId}
                        />
                      </div>
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ fontSize: 10.5, padding: '6px 10px' }}
                        onClick={() => deployLocoToStationDepot(deployLocoId, effDeploySt)}
                      >
                        Taruh {LOCO_CATALOG[deployLocoId]?.code ?? deployLocoId} di Depo{' '}
                        {game.stations[effDeploySt]?.code ?? effDeploySt}
                      </button>

                      {stationedEntries.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {stationedEntries.map((e) => (
                            <span
                              key={`${e.stId}_${e.lid}`}
                              className="badge-tag mono"
                              style={{ background: 'var(--cobalt-soft)', color: 'var(--cobalt)' }}
                            >
                              {game.stations[e.stId]?.code ?? e.stId}: {LOCO_CATALOG[e.lid]?.code ?? e.lid} ×{e.qty}
                            </span>
                          ))}
                        </div>
                      )}

                      {repairJobs.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px dashed var(--rule-soft)', paddingTop: 6 }}>
                          <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
                            SERVIS LOKOMOTIF (6 JAM)
                          </span>
                          {repairJobs.map((j) => (
                            <div key={j.id} className="mono" style={{ fontSize: 10, color: 'var(--ink)' }}>
                              • {LOCO_CATALOG[j.locoSpecId]?.code ?? j.locoSpecId} @{' '}
                              {game.stations[j.stationId]?.code ?? j.stationId} — sisa{' '}
                              {Math.max(1, Math.ceil(j.remainingSimSec / 60))} mnt
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}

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
