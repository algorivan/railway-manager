import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Box,
  Crosshair,
  Fuel,
  Lock,
  Plus,
  Search,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  ELECTRICITY_PRICE_PER_KWH,
  RESCUE_UNIT_PURCHASE_COST,
  isElectricEmuTrain,
  ensureBalaiYasaMap,
  estimateRescueDispatch,
  evaluateTrainMaintenance,
  formatMaintenanceRemaining,
  formatTrainServiceLabel,
  getBalaiYasaSlotLevel,
  getBalaiYasaSlots,
  getBalaiYasaUpgradeCost,
  getDepotInventory,
  getDepotInventoryCount,
  getDepotWorkshopUpgradeCost,
  getEligibleRescueDepotStations,
  getMaintenanceTierSpec,
  getNextFuelTankUpgrade,
} from '../sim/engine';
import {
  getBalaiYasaGeoPosition,
  getDepotGeoPosition,
  getStationMaxPlatformCount,
  getStationPlatformCount,
  getStationPlatformOccupancy,
  getStationPlatformUpgradeCost,
  stationHasMapDepot,
} from '../sim/facilities';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import { useGameStore, type DepotHubTab } from '../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { InfoGuideButton } from './GuidebookPanel';
import { PanelSideGuide } from './PanelSideGuide';
import { PriceTag } from './PriceTag';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneStockCatalog } from './StandaloneStockCatalog';

export function DepotFuelPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const depotInitialTab = useGameStore((s) => s.depotInitialTab);
  const depotInitialTargetId = useGameStore((s) => s.depotInitialTargetId);
  const clearDepotInitialState = useGameStore((s) => s.clearDepotInitialState);
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);
  const openDepo3DView = useGameStore((s) => s.openDepo3DView);
  const openBalaiYasa3DView = useGameStore((s) => s.openBalaiYasa3DView);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);

  const buyFuel = useGameStore((s) => s.buyFuel);
  const upgradeFuelTank = useGameStore((s) => s.upgradeFuelTank);
  const upgradeServiceSlots = useGameStore((s) => s.upgradeServiceSlots);
  const upgradeBalaiYasaSlots = useGameStore((s) => s.upgradeBalaiYasaSlots);
  const unlockBalaiYasa = useGameStore((s) => s.unlockBalaiYasa);
  const upgradeStationPlatforms = useGameStore((s) => s.upgradeStationPlatforms);
  const shuntTrainBetweenDepotAndPlatform = useGameStore((s) => s.shuntTrainBetweenDepotAndPlatform);
  const setMaintenanceAutoSchedule = useGameStore((s) => s.setMaintenanceAutoSchedule);
  const sendToMaintenance = useGameStore((s) => s.sendToMaintenance);
  const scheduleBulkMaintenance = useGameStore((s) => s.scheduleBulkMaintenance);
  const buyRescueUnit = useGameStore((s) => s.buyRescueUnit);
  const relocateRescueUnit = useGameStore((s) => s.relocateRescueUnit);
  const dispatchRescueUnit = useGameStore((s) => s.dispatchRescueUnit);
  const dispatchRescueToHazard = useGameStore((s) => s.dispatchRescueToHazard);
  const payAccidentCompensation = useGameStore((s) => s.payAccidentCompensation);
  const deployLocoToStationDepot = useGameStore((s) => s.deployLocoToStationDepot);
  const attachCarriageFromInventory = useGameStore((s) => s.attachCarriageFromInventory);

  const [tab, setTab] = useState<DepotHubTab>('maintenance');
  const [fuelRedStep, setFuelRedStep] = useState<1 | 2>(1);
  const [targetTrainBySpec, setTargetTrainBySpec] = useState<Record<string, string>>({});
  const [newRescueDepotId, setNewRescueDepotId] = useState('');
  const [deployLocoId, setDeployLocoId] = useState('BB304');

  // Scalable Master-Detail state for Depo & Balai Yasa
  const [depotSearch, setDepotSearch] = useState('');
  const [depotClassFilter, setDepotClassFilter] = useState<'all' | 'besar' | 'menengah'>('all');
  const [selectedDepotId, setSelectedDepotId] = useState<string>('');
  const [byFilter, setByFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [selectedById, setSelectedById] = useState<string>('');

  useEffect(() => {
    if (!depotInitialTab && !depotInitialTargetId) return;
    if (depotInitialTab) setTab(depotInitialTab);
    if (depotInitialTab === 'depo' && depotInitialTargetId) {
      setSelectedDepotId(depotInitialTargetId);
    } else if (depotInitialTab === 'balai_yasa' && depotInitialTargetId) {
      setSelectedById(depotInitialTargetId);
    }
    clearDepotInitialState();
  }, [depotInitialTab, depotInitialTargetId, clearDepotInitialState]);

  const balaiYasaList = useMemo(() => {
    if (!game) return [];
    return Object.values(ensureBalaiYasaMap(game));
  }, [game]);

  const depotStations = useMemo(() => {
    if (!game) return [];
    const activeStabledDepotIds = new Set<string>();
    for (const tr of Object.values(game.trainsets)) {
      if (tr.stablingLocation === 'depot' || tr.status === 'parked') {
        const depId = tr.stablingDepotStationId ?? tr.lastStationId;
        if (depId) activeStabledDepotIds.add(depId);
      }
    }
    return Object.values(game.stations)
      .filter((st) => !st.isJunctionNode && ((st.unlocked && stationHasMapDepot(st)) || (activeStabledDepotIds.has(st.id) && stationHasMapDepot(st))))
      .sort((a, b) => {
        if (a.stationClass !== b.stationClass) {
          return a.stationClass === 'besar' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [game]);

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

  const tankUpgrade = getNextFuelTankUpgrade(game);
  const tankUpgradeCost = tankUpgrade.cost;
  const slotUpgradeCost = getDepotWorkshopUpgradeCost(game);
  const balaiYasaSlots = getBalaiYasaSlots(game);
  const balaiYasaLevel = getBalaiYasaSlotLevel(game);
  const balaiYasaUpgradeCost = getBalaiYasaUpgradeCost(game);
  const trains = Object.values(game.trainsets);
  const evaluatedTrains = trains.map((t) => ({
    train: t,
    maint: evaluateTrainMaintenance(t, game.simTimeSec),
  }));
  const activeDepotMaint = trains.filter(
    (t) => t.status === 'maintenance' && (t.maintenance?.activeServiceFacility ?? 'depot') !== 'balai_yasa'
  );
  const activeBalaiYasaMaint = trains.filter(
    (t) => t.status === 'maintenance' && t.maintenance?.activeServiceFacility === 'balai_yasa'
  );
  const queuedDepotMaint = trains.filter(
    (t) => t.pendingTransition?.kind === 'maintenance' && t.pendingTransition.maintenanceKind !== 'PA'
  );
  const queuedBalaiYasaMaint = trains.filter(
    (t) => t.pendingTransition?.kind === 'maintenance' && t.pendingTransition.maintenanceKind === 'PA'
  );
  const overdueDepotTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.isOverdue &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const dueDepotTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.isDueOrOverdue &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const upcomingTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.needsAttention &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const paAttentionTrains = evaluatedTrains.filter(
    ({ train: t, maint }) =>
      maint.pa.ratio >= 0.85 &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown' &&
      t.pendingTransition?.kind !== 'maintenance'
  );
  const brokenTrains = trains.filter((t) => t.status === 'breakdown');
  const activeHazards = Object.values(game.trackHazards ?? {}).filter((h) => !h.resolved);
  const unpaidAccidents = (game.accidentIncidents ?? []).filter((a) => !a.compensationPaid);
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

  const unlockedByCount = balaiYasaList.filter((by) => by.unlocked).length;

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

  const showFuelGuide = tab === 'maintenance' && game.tutorialStep === 5;

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div
        className={`panel-with-guide-shell ${showFuelGuide ? 'has-guide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {showFuelGuide && (
          <PanelSideGuide
            tag={`ISI BBM ${fuelRedStep}/2`}
            title="Panduan Isi Solar Depo"
            instruction={
              fuelRedStep === 1
                ? '1. Pantau grafik Harga Solar Industri di bawah (hijau = murah, merah = mahal).'
                : '2. Klik tombol Penuhkan (kotak merah) untuk mengisi tangki solar depo!'
            }
            actions={
              <button
                type="button"
                className="game-btn primary"
                style={{ padding: '4px 10px', fontSize: 10 }}
                onClick={() => {
                  sfx.click();
                  setFuelRedStep((s) => (s === 1 ? 2 : 1));
                }}
              >
                {fuelRedStep === 1 ? 'Lanjut ke Langkah 2 →' : '← Cek Harga Solar'}
              </button>
            }
          />
        )}

        <div className="game-panel" onClick={(e) => e.stopPropagation()}>
          <div className="panel-header">
            <div className="panel-title">
              <Fuel size={16} />
              <span>Depo &amp; Balai Yasa</span>
              <InfoGuideButton topic="depo_by" />
            </div>
            <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
              <X size={15} />
            </button>
          </div>

          <div className="panel-tabs">
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>KRL</button>
            <button
              type="button"
              className={`tab-btn ${tab === 'maintenance' ? 'active' : ''}`}
              onClick={() => setTab('maintenance')}
            >
              Maintenance
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'depo' ? 'active' : ''}`}
              onClick={() => setTab('depo')}
            >
              Depo ({depotStations.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'balai_yasa' ? 'active' : ''}`}
              onClick={() => setTab('balai_yasa')}
            >
              Balai Yasa ({unlockedByCount}/{balaiYasaList.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'inventory' ? 'active' : ''}`}
              onClick={() => setTab('inventory')}
            >
              Gudang ({invCounts.total})
            </button>
          </div>

          <div className="panel-body">
            {/* TAB 1: PERAWATAN, SOLAR & TANGGAP DARURAT */}
            {tab === 'maintenance' && (
              <>
                <div
                  className={`game-card highlight${
                    game.tutorialStep === 5 && fuelRedStep === 2 ? ' tutorial-red-box' : ''
                  }`}
                >
                  {game.tutorialStep === 5 && fuelRedStep === 2 && (
                    <span className="tutorial-red-tag">2. Isi Tangki Solar Depo</span>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 800 }}>STOK SOLAR DEPO</span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 14,
                        fontWeight: 800,
                        color: pct < 25 ? 'var(--vermilion)' : 'var(--emerald)',
                      }}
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
                    <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                      Tangki Lv.{tankUpgrade.currentLevel}/{tankUpgrade.maxLevel}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(() => {
                      const smallStep = fuel.maxCapacityLiters >= 300_000 ? 50_000 : fuel.maxCapacityLiters >= 120_000 ? 15_000 : 2_000;
                      const medStep = fuel.maxCapacityLiters >= 300_000 ? 150_000 : fuel.maxCapacityLiters >= 120_000 ? 50_000 : 5_000;
                      return [smallStep, medStep, spaceLeft];
                    })().map((amt, idx) => {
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

                {/* Suplai Listrik Traksi LAA 1500V DC (KRL Commuter Line) */}
                {(() => {
                  const krlCount = Object.values(game.trainsets).filter((t) => isElectricEmuTrain(t)).length;
                  const electrifiedUnlocked = Object.values(game.segments).filter(
                    (s) => s.unlocked && s.isElectrified
                  ).length;
                  const todayElecRp = Math.round(game.finance.todayElectricityCost ?? 0);
                  const estTodayKwh = Math.round(todayElecRp / (ELECTRICITY_PRICE_PER_KWH * 7));
                  return (
                    <div
                      className="game-card"
                      style={{
                        borderColor: 'rgba(2, 132, 199, 0.35)',
                        background: 'rgba(2, 132, 199, 0.05)',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 800, color: '#0369a1' }}>
                          <Zap size={14} /> SUPLAI LISTRIK LAA 1500V DC
                        </span>
                        <InfoGuideButton topic="krl" />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, fontSize: 11 }}>
                        <div className="ops-inset" style={{ padding: '6px 8px' }}>
                          <div style={{ fontSize: 9.5, color: 'var(--muted)', fontWeight: 700 }}>Armada KRL</div>
                          <strong className="mono">{krlCount} unit</strong>
                        </div>
                        <div className="ops-inset" style={{ padding: '6px 8px' }}>
                          <div style={{ fontSize: 9.5, color: 'var(--muted)', fontWeight: 700 }}>Petak LAA</div>
                          <strong className="mono">{electrifiedUnlocked} aktif</strong>
                        </div>
                        <div className="ops-inset" style={{ padding: '6px 8px' }}>
                          <div style={{ fontSize: 9.5, color: 'var(--muted)', fontWeight: 700 }}>Energi Hari Ini</div>
                          <strong className="mono">{estTodayKwh.toLocaleString('id-ID')} kWh</strong>
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 10.5 }}>
                        <span style={{ color: 'var(--muted)' }}>
                          Overhaul PA KRL dipusatkan di <strong>BY Manggarai</strong>
                        </span>
                        <PriceTag amount={todayElecRp} suffix="hari ini" tone="cost" size="xs" />
                      </div>
                    </div>
                  );
                })()}

                <div
                  className={`game-card${
                    game.tutorialStep === 5 && fuelRedStep === 1 ? ' tutorial-red-box' : ''
                  }`}
                >
                  {game.tutorialStep === 5 && fuelRedStep === 1 && (
                    <span className="tutorial-red-tag">1. Pantau Grafik Harga Solar</span>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 800 }}>HARGA SOLAR INDUSTRI</span>
                    <span className="mono" style={{ fontSize: 14, fontWeight: 800, color: priceStatus.color }}>
                      {formatRupiahExact(fuel.marketPricePerLiter)}/L · {priceStatus.label}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      gap: 3,
                      height: 46,
                      padding: '5px 4px 2px',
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
                    disabled={tankUpgrade.isMax || game.cash < tankUpgradeCost}
                    onClick={upgradeFuelTank}
                  >
                    <ArrowUpCircle size={13} />
                    {tankUpgrade.isMax
                      ? 'Tangki Maksimal (1.000.000 L)'
                      : `Upgrade +${Math.round(tankUpgrade.addLiters / 1000)}k L → ${(tankUpgrade.nextCapacityLiters / 1000).toLocaleString('id-ID')}k L (${formatRupiahCompact(tankUpgradeCost)})`}
                  </button>
                </div>

                {/* Bengkel Depo P1–P12 */}
                <div className="game-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                      <Wrench size={14} color="var(--cobalt)" />
                      <span>
                        BENGKEL DEPO P1–P12 ({activeDepotMaint.length}/{fuel.serviceSlots})
                      </span>
                      <InfoGuideButton topic="maintenance" />
                    </div>
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '4px 9px', fontSize: 10.5 }}
                      disabled={fuel.serviceSlotLevel >= 5 || game.cash < slotUpgradeCost}
                      onClick={upgradeServiceSlots}
                    >
                      {fuel.serviceSlotLevel >= 5
                        ? 'Maks'
                        : `+1 Slot (${formatRupiahCompact(slotUpgradeCost)})`}
                    </button>
                  </div>

                  {activeDepotMaint.length === 0 ? (
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      Tidak ada KA dalam perawatan berkala
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {activeDepotMaint.map((t) => {
                        const tier = t.maintenance?.activeServiceKind ?? 'P1';
                        const hrs = (t.timerSimSec / 3600).toFixed(1);
                        return (
                          <div
                            key={t.id}
                            className="badge-tag mono"
                            style={{
                              background: 'var(--amber-soft)',
                              color: 'var(--amber)',
                              border: '1px solid var(--amber)',
                            }}
                          >
                            {t.name} ({tier}) · {hrs}j
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div style={{ paddingTop: 6, borderTop: '1px dashed var(--rule-soft)', display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5 }}>
                      <strong style={{ color: 'var(--ink)' }}>JADWAL MASSAL</strong>
                      {queuedDepotMaint.length > 0 && (
                        <span className="mono" style={{ color: 'var(--cobalt)', fontWeight: 800 }}>
                          {queuedDepotMaint.length} antre
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`game-btn${overdueDepotTrains.length > 0 ? ' danger' : ''}`}
                        style={{ flex: 1, fontSize: 10.5, padding: '5px 7px' }}
                        disabled={overdueDepotTrains.length === 0}
                        onClick={() => scheduleBulkMaintenance({ minUrgency: 'overdue', includePa: false })}
                      >
                        Overdue ({overdueDepotTrains.length})
                      </button>
                      <button
                        type="button"
                        className="game-btn"
                        style={{ flex: 1, fontSize: 10.5, padding: '5px 7px' }}
                        disabled={dueDepotTrains.length === 0}
                        onClick={() => scheduleBulkMaintenance({ minUrgency: 'due', includePa: false })}
                      >
                        Jatuh Tempo ({dueDepotTrains.length})
                      </button>
                      <button
                        type="button"
                        className="game-btn"
                        style={{ flex: 1, fontSize: 10.5, padding: '5px 7px' }}
                        disabled={upcomingTrains.length === 0}
                        onClick={() => scheduleBulkMaintenance({ minUrgency: 'upcoming', includePa: false })}
                      >
                        ≥85% ({upcomingTrains.length})
                      </button>
                    </div>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '5px 8px',
                        borderRadius: 8,
                        background: 'var(--surface-alt)',
                        border: '1px solid var(--rule-soft)',
                        fontSize: 10.5,
                        cursor: 'pointer',
                      }}
                    >
                      <span>
                        <strong>Auto-Jadwal P1–P12</strong> saat jatuh tempo
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(fuel.autoSchedulePeriodic)}
                        onChange={(e) => setMaintenanceAutoSchedule({ autoSchedulePeriodic: e.target.checked })}
                      />
                    </label>
                  </div>
                </div>

                {/* Overhaul PA Balai Yasa */}
                <div className="game-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                      <span>
                        OVERHAUL PA BALAI YASA ({activeBalaiYasaMaint.length}/{balaiYasaSlots} BAY)
                      </span>
                      <InfoGuideButton topic="maintenance" />
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="game-btn"
                        style={{ padding: '4px 8px', fontSize: 10 }}
                        onClick={() => setTab('balai_yasa')}
                      >
                        Kelola BY
                      </button>
                      <button
                        type="button"
                        className="game-btn"
                        style={{ padding: '4px 8px', fontSize: 10 }}
                        disabled={balaiYasaLevel >= 5 || game.cash < balaiYasaUpgradeCost}
                        onClick={upgradeBalaiYasaSlots}
                      >
                        {balaiYasaLevel >= 5 ? 'Maks' : `+1 Bay (${formatRupiahCompact(balaiYasaUpgradeCost)})`}
                      </button>
                    </div>
                  </div>

                  {activeBalaiYasaMaint.length === 0 ? (
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      Bay PA kosong{queuedBalaiYasaMaint.length > 0 ? ` · ${queuedBalaiYasaMaint.length} antre` : ''}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {activeBalaiYasaMaint.map((t) => {
                        const hrs = Math.max(1, Math.ceil(t.timerSimSec / 3600));
                        return (
                          <div
                            key={t.id}
                            className="badge-tag mono"
                            style={{
                              background: 'var(--kai-orange-soft)',
                              color: '#b45309',
                              border: '1px solid var(--kai-orange)',
                            }}
                          >
                            {t.name} ({t.maintenance?.activeBalaiYasaName ?? 'BY'}) · {hrs}j
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {paAttentionTrains.length > 0 && (
                    <div style={{ display: 'grid', gap: 5 }}>
                      {paAttentionTrains.map(({ train: t, maint }) => {
                        const paSpec = getMaintenanceTierSpec('PA', t.locoSpecId);
                        return (
                          <div
                            key={t.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '5px 8px',
                              borderRadius: 8,
                              background:
                                maint.pa.urgency === 'critical' || maint.pa.urgency === 'overdue'
                                  ? 'var(--vermilion-soft)'
                                  : 'var(--amber-soft)',
                              border: `1px solid ${
                                maint.pa.urgency === 'critical' || maint.pa.urgency === 'overdue'
                                  ? 'var(--vermilion)'
                                  : 'var(--amber)'
                              }`,
                              fontSize: 10.5,
                            }}
                          >
                            <span>
                              <strong>{formatTrainServiceLabel(game, t)}</strong> ·{' '}
                              {formatMaintenanceRemaining('pa', maint)} ({Math.round(maint.pa.ratio * 100)}%)
                            </span>
                            <button
                              type="button"
                              className="game-btn primary"
                              style={{ padding: '4px 8px', fontSize: 10 }}
                              onClick={() => sendToMaintenance(t.id, 'auto', undefined, 'PA')}
                            >
                              Kirim PA ({formatRupiahCompact(paSpec.costRp)})
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '5px 8px',
                      borderRadius: 8,
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--rule-soft)',
                      fontSize: 10.5,
                      cursor: 'pointer',
                    }}
                  >
                    <span>
                      <strong>Auto-Jadwal PA</strong> saat jatuh tempo
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(fuel.autoSchedulePa)}
                      onChange={(e) => setMaintenanceAutoSchedule({ autoSchedulePa: e.target.checked })}
                    />
                  </label>
                </div>

                {/* Kereta Penolong (NR), Hambatan Jalur & Insiden */}
                <div className="game-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800 }}>
                      <span>KERETA PENOLONG (NR · {rescueUnits.length})</span>
                      <InfoGuideButton topic="rescue" />
                    </div>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                      {eligibleRescueDepots.length} Depo Besar
                    </span>
                  </div>

                  {unpaidAccidents.length > 0 && (
                    <div style={{ display: 'grid', gap: 5 }}>
                      {unpaidAccidents.map((inc) => {
                        const seg = game.segments[inc.segmentId];
                        const stA = seg ? game.stations[seg.fromId] : undefined;
                        const stB = seg ? game.stations[seg.toId] : undefined;
                        const midLat = stA && stB ? (stA.lat + stB.lat) / 2 : null;
                        const midLng = stA && stB ? (stA.lng + stB.lng) / 2 : null;
                        const kindLabel =
                          inc.kind === 'collision'
                            ? 'Tabrakan KA'
                            : inc.kind === 'derailment'
                              ? 'Anjlokan KA'
                              : 'Insiden JPL';
                        return (
                          <div
                            key={inc.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '6px 8px',
                              background: 'var(--vermilion-soft)',
                              border: '1px solid var(--vermilion)',
                              borderRadius: 8,
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: 11, color: 'var(--vermilion)' }}>
                                {kindLabel} · {inc.trainName} ({inc.totalCasualties} Korban)
                              </strong>
                              <div className="mono" style={{ fontSize: 9.5, color: 'var(--ink)' }}>
                                Santunan: {formatRupiahCompact(inc.compensationAmount)}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                              {midLat !== null && midLng !== null && (
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '4px 7px', fontSize: 10 }}
                                  onClick={() => {
                                    focusMapLocation(midLat, midLng, 2.6);
                                    setActivePanel(null);
                                  }}
                                >
                                  Peta
                                </button>
                              )}
                              <button
                                type="button"
                                className="game-btn danger"
                                style={{ padding: '4px 8px', fontSize: 10 }}
                                disabled={game.cash < inc.compensationAmount}
                                onClick={() => payAccidentCompensation(inc.id)}
                              >
                                Bayar Santunan
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeHazards.length > 0 && (
                    <div style={{ display: 'grid', gap: 5 }}>
                      {activeHazards.map((hz) => (
                        <div
                          key={hz.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--vermilion-soft)',
                            border: '1px solid var(--vermilion)',
                          }}
                        >
                          <div style={{ fontSize: 10.5 }}>
                            <strong style={{ color: 'var(--vermilion)' }}>{hz.title}</strong>
                            <div className="mono" style={{ fontSize: 9.5, color: 'var(--ink)' }}>
                              Sisa {Math.max(1, Math.ceil(hz.remainingWorkSimSec / 3600))}j ·{' '}
                              {hz.assignedRescueIds.length} NR
                            </div>
                          </div>
                          {!hz.autoClearAtSimSec && (
                            <button
                              type="button"
                              className="game-btn primary"
                              style={{ padding: '4px 8px', fontSize: 10, flexShrink: 0 }}
                              onClick={() => dispatchRescueToHazard(hz.id)}
                            >
                              + Kirim NR
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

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
                              borderRadius: 8,
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: 11, color: 'var(--vermilion)' }}>
                                {bt.name} MOGOK ({Math.round(bt.delayMin ?? 0)} mnt)
                              </strong>
                              <div className="mono" style={{ fontSize: 9.5, color: 'var(--ink)' }}>
                                {assignedRu
                                  ? `${assignedRu.code}: ${assignedRu.status === 'recovering' ? 'Evakuasi' : 'Menuju lokasi'}`
                                  : est
                                    ? `Terdekat: ${est.rescueUnit.code} · ${Math.round(est.distanceKm)} km · ~${est.etaMin}m`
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

                  <div style={{ display: 'grid', gap: 5 }}>
                    {rescueUnits.map((ru) => {
                      const homeSt = game.stations[ru.homeDepotStationId];
                      const curSt = game.stations[ru.currentStationId];
                      const statusLabel =
                        ru.status === 'standby'
                          ? 'SIAGA'
                          : ru.status === 'en_route'
                            ? 'MENUJU'
                            : ru.status === 'recovering'
                              ? 'EVAKUASI'
                              : 'KEMBALI';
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
                            borderRadius: 8,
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
                                  borderRadius: 4,
                                  background:
                                    ru.status === 'standby'
                                      ? 'rgba(15,118,110,0.12)'
                                      : 'var(--amber-soft)',
                                  color: ru.status === 'standby' ? '#0f766e' : 'var(--amber)',
                                }}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                              Depo {homeSt?.code ?? ru.homeDepotStationId}
                              {ru.status !== 'standby' ? ` · ${curSt?.code ?? ru.currentStationId}` : ''}
                              {ru.rescuesCompleted > 0 ? ` · ${ru.rescuesCompleted}×` : ''}
                            </div>
                          </div>
                          {ru.status === 'standby' && eligibleRescueDepots.length > 1 && (
                            <SearchableSelect
                              style={{ minWidth: 136, maxWidth: 160 }}
                              value={ru.homeDepotStationId}
                              searchPlaceholder="Cari depo..."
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
                        searchPlaceholder="Pilih depo penempatan..."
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
            )}

            {/* TAB 2: MASTER-DETAIL DEPO (SCALABLE FOR MANY UNLOCKED STATIONS) */}
            {tab === 'depo' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                        className={`game-btn ${depotClassFilter === id ? 'primary' : ''}`}
                        style={{ padding: '4px 8px', fontSize: 10 }}
                        onClick={() => setDepotClassFilter(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact Scalable Depo Grid Selector */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                    gap: 6,
                    maxHeight: 168,
                    overflowY: 'auto',
                    paddingRight: 2,
                  }}
                >
                  {filteredDepots.map((st) => {
                    const stabledCount = trains.filter(
                      (t) =>
                        (t.stablingDepotStationId ?? t.lastStationId) === st.id &&
                        (t.stablingLocation === 'depot' || t.status === 'parked') &&
                        t.status !== 'maintenance'
                    ).length;
                    const spareLocosCount = Object.values(game.stationLocoDepots?.[st.id] ?? {}).reduce(
                      (sum, qty) => sum + qty,
                      0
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
                        style={{
                          textAlign: 'left',
                          padding: '7px 8px',
                          borderRadius: 9,
                          background: isSelected ? 'var(--cobalt-soft)' : 'var(--paper)',
                          border: `1.5px solid ${isSelected ? 'var(--cobalt)' : 'var(--rule-soft)'}`,
                          cursor: 'pointer',
                          display: 'grid',
                          gap: 3,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong className="mono" style={{ fontSize: 11, color: 'var(--ink)' }}>
                            DEPO {st.code}
                          </strong>
                          <span
                            className="mono"
                            style={{
                              fontSize: 8.5,
                              fontWeight: 700,
                              color: st.stationClass === 'besar' ? 'var(--cobalt)' : 'var(--muted)',
                            }}
                          >
                            {st.stationClass === 'besar' ? 'BESAR' : 'MNG'}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: 9.5,
                            color: 'var(--muted)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {st.name}
                        </div>
                        <div className="mono" style={{ fontSize: 9, color: 'var(--ink)' }}>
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
                        t.status !== 'maintenance'
                    );
                    const spareLocosHere = Object.entries(
                      game.stationLocoDepots?.[activeDepot.id] ?? {}
                    ).filter(([, qty]) => qty > 0);
                    const repairsHere = (game.locoRepairQueue ?? []).filter(
                      (j) => j.stationId === activeDepot.id
                    );

                    return (
                      <div className="game-card highlight" style={{ gap: 9 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)' }}>
                              Depo {activeDepot.name} ({activeDepot.code})
                            </div>
                            <div className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                              {activeDepot.daop ?? 'Daop Jawa'} · Kelas {activeDepot.stationClass.toUpperCase()}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="game-btn primary"
                              style={{ padding: '5px 9px', fontSize: 10.5 }}
                              onClick={() => {
                                sfx.click();
                                openDepo3DView(activeDepot.id);
                              }}
                            >
                              <Box size={12} /> Lihat Depo
                            </button>
                            <button
                              type="button"
                              className="game-btn"
                              style={{ padding: '5px 9px', fontSize: 10.5 }}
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
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--paper)',
                            border: '1px solid var(--rule-soft)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 11, fontWeight: 700 }}>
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
                              className="game-btn primary"
                              style={{ padding: '4px 8px', fontSize: 10 }}
                              disabled={game.cash < platformUpgradeCost}
                              onClick={() => upgradeStationPlatforms(activeDepot.id)}
                            >
                              +1 Peron ({formatRupiahCompact(platformUpgradeCost)})
                            </button>
                          ) : (
                            <span className="mono" style={{ fontSize: 10, color: 'var(--emerald)', fontWeight: 700 }}>
                              Maksimal
                            </span>
                          )}
                        </div>

                        {/* Stabled KA in this Depo */}
                        <div style={{ display: 'grid', gap: 5 }}>
                          <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                            KA SINGGAH DI DEPO ({stabledHere.length})
                          </div>
                          {stabledHere.length === 0 ? (
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                              Tidak ada KA singgah di Depo {activeDepot.code}
                            </div>
                          ) : (
                            stabledHere.map((tr) => (
                              <div
                                key={tr.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                  padding: '5px 8px',
                                  borderRadius: 8,
                                  background: 'var(--paper)',
                                  border: '1px solid var(--rule-soft)',
                                }}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <strong style={{ fontSize: 11 }}>{formatTrainServiceLabel(game, tr)}</strong>
                                  <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                    {tr.status === 'parked' ? 'Parkir' : 'Menunggu jadwal'}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '4px 8px', fontSize: 10, flexShrink: 0 }}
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
                          style={{
                            display: 'grid',
                            gap: 6,
                            paddingTop: 6,
                            borderTop: '1px dashed var(--rule-soft)',
                          }}
                        >
                          <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                            LOKOMOTIF CADANGAN DEPO {activeDepot.code}
                          </div>
                          {spareLocosHere.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                              {spareLocosHere.map(([lid, qty]) => (
                                <span
                                  key={lid}
                                  className="badge-tag mono"
                                  style={{ background: 'var(--cobalt-soft)', color: 'var(--cobalt)' }}
                                >
                                  {LOCO_CATALOG[lid]?.code ?? lid} ×{qty}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Belum ada loko cadangan</div>
                          )}

                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <SearchableSelect
                              style={{ flex: 1, minWidth: 0 }}
                              value={deployLocoId}
                              searchPlaceholder="Pilih lokomotif..."
                              options={Object.values(LOCO_CATALOG).map((l) => ({
                                value: l.id,
                                label: l.code,
                                sublabel: l.floodCapable
                                  ? 'Tahan Banjir'
                                  : formatRupiahCompact(l.purchasePrice),
                              }))}
                              onChange={setDeployLocoId}
                            />
                            <button
                              type="button"
                              className="game-btn primary"
                              style={{ padding: '6px 9px', fontSize: 10, flexShrink: 0 }}
                              onClick={() => deployLocoToStationDepot(deployLocoId, activeDepot.id)}
                            >
                              Taruh Loko
                            </button>
                          </div>

                          {repairsHere.length > 0 && (
                            <div style={{ display: 'grid', gap: 3 }}>
                              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
                                SERVIS LOKOMOTIF AKTIF
                              </span>
                              {repairsHere.map((j) => (
                                <div key={j.id} className="mono" style={{ fontSize: 10, color: 'var(--ink)' }}>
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
                  <div className="game-card" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    Depo tidak ditemukan
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: MASTER-DETAIL BALAI YASA (6 CANONICAL WORKSHOPS) */}
            {tab === 'balai_yasa' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 5 }}>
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
                        className={`game-btn ${byFilter === id ? 'primary' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 10 }}
                        onClick={() => setByFilter(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <InfoGuideButton topic="depo_by" />
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))',
                    gap: 6,
                  }}
                >
                  {filteredBalaiYasa.map((by) => {
                    const isSelected = activeBalaiYasa?.id === by.id;
                    const activeHere = activeBalaiYasaMaint.filter(
                      (t) => t.maintenance?.activeBalaiYasaName === by.name
                    ).length;
                    return (
                      <button
                        key={by.id}
                        type="button"
                        onClick={() => {
                          sfx.click();
                          setSelectedById(by.id);
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '8px 9px',
                          borderRadius: 9,
                          background: isSelected
                            ? by.unlocked
                              ? 'var(--kai-orange-soft)'
                              : 'var(--surface-alt)'
                            : 'var(--paper)',
                          border: `1.5px solid ${
                            isSelected
                              ? by.unlocked
                                ? 'var(--kai-orange)'
                                : 'var(--cobalt)'
                              : 'var(--rule-soft)'
                          }`,
                          cursor: 'pointer',
                          display: 'grid',
                          gap: 3,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <strong style={{ fontSize: 11, color: by.unlocked ? '#b45309' : 'var(--muted)' }}>
                            {by.code}
                          </strong>
                          <span
                            className="mono"
                            style={{
                              fontSize: 8.5,
                              fontWeight: 800,
                              padding: '1px 5px',
                              borderRadius: 4,
                              background: by.unlocked ? 'rgba(15,118,110,0.12)' : 'var(--surface-alt)',
                              color: by.unlocked ? '#0f766e' : 'var(--muted)',
                            }}
                          >
                            {by.unlocked ? 'AKTIF' : 'KUNCI'}
                          </span>
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--ink)', fontWeight: 600 }}>
                          {by.name.replace('Balai Yasa ', '')}
                        </div>
                        <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                          {by.unlocked ? `PA aktif: ${activeHere}` : formatRupiahCompact(by.unlockCost)}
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
                        (seg.fromId === activeBalaiYasa.stationId || seg.toId === activeBalaiYasa.stationId)
                    );
                    const corridorReady = Boolean(hostSt?.unlocked || hasAdjUnlocked);
                    const canUnlock =
                      !activeBalaiYasa.unlocked && corridorReady && game.cash >= activeBalaiYasa.unlockCost;
                    const byGeo = getBalaiYasaGeoPosition(activeBalaiYasa, game.stations);
                    const paHere = activeBalaiYasaMaint.filter(
                      (t) => t.maintenance?.activeBalaiYasaName === activeBalaiYasa.name
                    );

                    return (
                      <div className="game-card highlight" style={{ gap: 9 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)' }}>
                              {activeBalaiYasa.name}
                            </div>
                            <div className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                              {activeBalaiYasa.regionLabel} · Cabang {activeBalaiYasa.stationId}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {activeBalaiYasa.unlocked && (
                              <button
                                type="button"
                                className="game-btn primary"
                                style={{ padding: '5px 9px', fontSize: 10.5 }}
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
                                className="game-btn"
                                style={{ padding: '5px 9px', fontSize: 10.5 }}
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

                        <div style={{ fontSize: 10.5, color: 'var(--ink)' }}>
                          {activeBalaiYasa.specialty}
                        </div>

                        {activeBalaiYasa.unlocked ? (
                          <>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="fleet-rakit-btn"
                                style={{ flex: 1 }}
                                onClick={() => {
                                  sfx.click();
                                  openFleetAssembly(activeBalaiYasa.id);
                                }}
                              >
                                <Plus size={13} /> Rakit Armada di {activeBalaiYasa.code}
                              </button>
                              <button
                                type="button"
                                className="game-btn"
                                style={{ padding: '6px 10px', fontSize: 10.5 }}
                                disabled={balaiYasaLevel >= 5 || game.cash < balaiYasaUpgradeCost}
                                onClick={upgradeBalaiYasaSlots}
                              >
                                {balaiYasaLevel >= 5
                                  ? `Bay PA Maks (${balaiYasaSlots})`
                                  : `+1 Bay PA (${formatRupiahCompact(balaiYasaUpgradeCost)})`}
                              </button>
                            </div>

                            <div
                              style={{
                                display: 'grid',
                                gap: 4,
                                padding: '6px 8px',
                                borderRadius: 8,
                                background: 'var(--paper)',
                                border: '1px solid var(--rule-soft)',
                              }}
                            >
                              <div className="mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>
                                OVERHAUL PA DI SINI ({paHere.length}) · TOTAL BAY {activeBalaiYasaMaint.length}/{balaiYasaSlots}
                              </div>
                              {paHere.length === 0 ? (
                                <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Tidak ada antrean PA</div>
                              ) : (
                                paHere.map((tr) => (
                                  <div key={tr.id} className="mono" style={{ fontSize: 10.5, color: '#b45309' }}>
                                    • {tr.name} / sisa {Math.max(1, Math.ceil(tr.timerSimSec / 3600))}j sim
                                  </div>
                                ))
                              )}
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="game-btn primary"
                            style={{ padding: '8px 12px', fontSize: 11 }}
                            disabled={!canUnlock}
                            onClick={() => unlockBalaiYasa(activeBalaiYasa.id)}
                          >
                            <Lock size={12} />{' '}
                            {corridorReady
                              ? `Buka ${activeBalaiYasa.name} (${formatRupiahCompact(activeBalaiYasa.unlockCost)})`
                              : `Buka Jalur ${activeBalaiYasa.stationId} Terlebih Dahulu`}
                          </button>
                        )}
                      </div>
                    );
                  })()}
              </div>
            )}

            {/* TAB 4: GUDANG SARANA & BELI SATUAN VISUAL */}
            {tab === 'inventory' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="game-card highlight">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800 }}>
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
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                      LOKOMOTIF DI GUDANG ({invCounts.locos})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                              padding: '7px 9px',
                              background: 'var(--paper)',
                              border: '1px solid var(--rule-soft)',
                              borderRadius: 8,
                            }}
                          >
                            <div className="catalog-unit-thumb">
                              <RealTrainUnitSvg kind="loco" specId={specId} livery="modern" view="side-card" hideBadge />
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <strong style={{ fontSize: 12 }}>{spec.code}</strong>
                                <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                                  ×{qty}
                                </span>
                              </div>
                              <div style={{ fontSize: 10, color: 'var(--muted)' }}>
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
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                      KERETA DI GUDANG ({invCounts.carriages})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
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
                              padding: '7px 9px',
                              background: 'var(--paper)',
                              border: '1px solid var(--rule-soft)',
                              borderRadius: 8,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div className="catalog-unit-thumb">
                                <RealTrainUnitSvg kind="coach" specId={specId} livery="modern" view="side-card" hideBadge />
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <strong style={{ fontSize: 11.5 }}>{spec.code} / {spec.name}</strong>
                                  <span className="badge-tag mono" style={{ background: 'var(--emerald)', color: '#fff' }}>
                                    ×{qty}
                                  </span>
                                </div>
                                <div style={{ fontSize: 10, color: 'var(--muted)' }}>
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
                              <div style={{ display: 'flex', gap: 6 }}>
                                <SearchableSelect
                                  style={{ flex: 1 }}
                                  value={targetId}
                                  searchPlaceholder="Pilih rangkaian..."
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
                  </div>
                )}

                <StandaloneStockCatalog game={game} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
