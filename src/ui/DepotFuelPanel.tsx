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
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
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
  getRescueUnitGeoPosition,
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
import { DataChips } from './Chips';
import { formatRupiahCompact } from './format';
import { InfoGuideButton } from './GuidebookPanel';
import { FullpageWorkspace } from './FullpageWorkspace';
import { PanelSideGuide } from './PanelSideGuide';
import { PriceTag } from './PriceTag';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneStockCatalog } from './StandaloneStockCatalog';

export function DepotFuelPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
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
    <FullpageWorkspace
      label="Halaman Depo dan Balai Yasa"
      icon={<Fuel size={16} />}
      title="Depo & Balai Yasa"
      info={<InfoGuideButton topic="depo_by" />}
      metrics={<PriceTag amount={game.cash} prefix="Kas" total tone={game.cash < 0 ? 'cost' : 'price'} />}
      guide={
        showFuelGuide && (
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
                className="game-btn primary u-p-4-10 u-fs-10"
                onClick={() => {
                  sfx.click();
                  setFuelRedStep((s) => (s === 1 ? 2 : 1));
                }}
              >
                {fuelRedStep === 1 ? 'Lanjut ke Langkah 2 →' : '← Cek Harga Solar'}
              </button>
            }
          />
        )
      }
      tabs={
        <>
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
        </>
      }
    >
          <div className="panel-body">
            {/* TAB 1: PERAWATAN, SOLAR & TANGGAP DARURAT */}
            {tab === 'maintenance' && (
              <div className="ws-masonry">
                <div
                  className={`game-card highlight${
                    game.tutorialStep === 5 && fuelRedStep === 2 ? ' tutorial-red-box' : ''
                  }`}
                >
                  {game.tutorialStep === 5 && fuelRedStep === 2 && (
                    <span className="tutorial-red-tag">2. Isi Tangki Solar Depo</span>
                  )}
                  <div className="u-row u-between">
                    <span className="u-fs-12 u-fw-800">STOK SOLAR DEPO</span>
                    <span
                      className="mono u-fs-14 u-fw-800"
                      style={{ color: pct < 25 ? 'var(--vermilion)' : 'var(--emerald)' }}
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

                  <div className="u-flex u-between u-fs-12">
                    <span className="mono">
                      <strong>{Math.round(fuel.currentLiters).toLocaleString('id-ID')} L</strong> dari{' '}
                      {fuel.maxCapacityLiters.toLocaleString('id-ID')} L
                    </span>
                    <span className="u-c-muted u-fs-11">
                      Tangki Lv.{tankUpgrade.currentLevel}/{tankUpgrade.maxLevel}
                    </span>
                  </div>

                  <div className="u-flex u-gap-6 u-wrap">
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
                          {label} <PriceTag amount={cost} size="xs" />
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
                  return (
                    <div
                      className="game-card u-gap-8"
                      style={{ background: 'var(--surface-tint-blue)' }}
                    >
                      <div className="u-row u-between u-gap-6">
                        <span className="u-iflex u-items-center u-gap-5 u-fs-12-5 u-fw-600 u-c-cobalt">
                          <Zap size={14} /> LAA 1500V DC
                        </span>
                        <InfoGuideButton topic="krl" />
                      </div>
                      <div className="u-row u-between u-gap-8 u-wrap u-fs-11-5">
                        <span className="u-c-ink u-fw-500">
                          <strong className="mono">{krlCount}</strong> KRL · <strong className="mono">{electrifiedUnlocked}</strong> petak · <strong>BY Manggarai</strong>
                        </span>
                        <PriceTag amount={todayElecRp} tone="cost" size="xs" />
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
                  <div className="u-row u-between">
                    <span className="u-fs-12 u-fw-800">HARGA SOLAR INDUSTRI</span>
                    <span className="mono u-fs-14 u-fw-800" style={{ color: priceStatus.color }}>
                      <PriceTag amount={fuel.marketPricePerLiter} exact suffix="per L" size="xs" /> · {priceStatus.label}
                    </span>
                  </div>

                  <div
                    className="u-flex u-items-end u-gap-3 u-bg-paper"
                    style={{ height: 46, padding: '5px 4px 2px', border: '1px solid var(--rule-soft)' }}
                  >
                    {fuel.priceHistory.map((p, idx) => {
                      const hPct = Math.max(15, ((p - minH) / Math.max(500, maxH - minH)) * 100);
                      return (
                        <div
                          className="u-flex-1"
                          key={idx}
                          style={{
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
                      : <>Upgrade {(tankUpgrade.nextCapacityLiters / 1000).toLocaleString('id-ID')}k L <PriceTag amount={tankUpgradeCost} size="xs" /></>}
                  </button>
                </div>

                {/* Bengkel Depo P1–P12 */}
                <div className="game-card">
                  <div className="u-row u-between u-gap-8">
                    <div className="u-row u-gap-6 u-fs-12 u-fw-800">
                      <Wrench size={14} color="var(--cobalt)" />
                      <span>
                        BENGKEL DEPO P1–P12 ({activeDepotMaint.length}/{fuel.serviceSlots})
                      </span>
                      <InfoGuideButton topic="maintenance" />
                    </div>
                    <button
                      type="button"
                      className="game-btn u-p-4-9 u-fs-10-5"
                      disabled={fuel.serviceSlotLevel >= 5 || game.cash < slotUpgradeCost}
                      onClick={upgradeServiceSlots}
                    >
                      {fuel.serviceSlotLevel >= 5
                        ? 'Maks'
                        : <>+1 Slot <PriceTag amount={slotUpgradeCost} size="xs" /></>}
                    </button>
                  </div>

                  {activeDepotMaint.length === 0 ? (
                    <div className="u-fs-11 u-c-muted">
                      Tidak ada KA dalam perawatan berkala
                    </div>
                  ) : (
                    <div className="u-flex u-gap-6 u-wrap">
                      {activeDepotMaint.map((t) => {
                        const tier = t.maintenance?.activeServiceKind ?? 'P1';
                        const hrs = (t.timerSimSec / 3600).toFixed(1);
                        return (
                          <div
                            key={t.id}
                            className="badge-tag mono u-bg-amber-soft u-c-amber"
                            style={{ border: '1px solid var(--amber)' }}
                          >
                            {t.name} ({tier}) · {hrs}j
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="u-grid u-gap-6" style={{ paddingTop: 6, borderTop: '1px dashed var(--rule-soft)' }}>
                    <div className="u-row u-between u-fs-10-5">
                      <strong className="u-c-ink">JADWAL MASSAL</strong>
                      {queuedDepotMaint.length > 0 && (
                        <span className="mono u-c-cobalt u-fw-800">
                          {queuedDepotMaint.length} antre
                        </span>
                      )}
                    </div>
                    <div className="u-flex u-gap-5 u-wrap">
                      <button
                        type="button"
                        className={`game-btn${overdueDepotTrains.length > 0 ? ' danger' : ''} u-flex-1 u-fs-10-5 u-p-5-7`}
                        disabled={overdueDepotTrains.length === 0}
                        onClick={() => scheduleBulkMaintenance({ minUrgency: 'overdue', includePa: false })}
                      >
                        Overdue ({overdueDepotTrains.length})
                      </button>
                      <button
                        type="button"
                        className="game-btn u-flex-1 u-fs-10-5 u-p-5-7"
                        disabled={dueDepotTrains.length === 0}
                        onClick={() => scheduleBulkMaintenance({ minUrgency: 'due', includePa: false })}
                      >
                        Jatuh Tempo ({dueDepotTrains.length})
                      </button>
                      <button
                        type="button"
                        className="game-btn u-flex-1 u-fs-10-5 u-p-5-7"
                        disabled={upcomingTrains.length === 0}
                        onClick={() => scheduleBulkMaintenance({ minUrgency: 'upcoming', includePa: false })}
                      >
                        ≥85% ({upcomingTrains.length})
                      </button>
                    </div>
                    <label
                      className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-bg-surface-alt u-fs-10-5 u-pointer"
                      style={{ border: '1px solid var(--rule-soft)' }}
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
                  <div className="u-row u-between u-gap-8">
                    <div className="u-row u-gap-6 u-fs-12 u-fw-800">
                      <span>
                        OVERHAUL PA BALAI YASA ({activeBalaiYasaMaint.length}/{balaiYasaSlots} BAY)
                      </span>
                      <InfoGuideButton topic="maintenance" />
                    </div>
                    <div className="u-flex u-gap-5">
                      <button
                        type="button"
                        className="game-btn u-p-4-8 u-fs-10"
                        onClick={() => setTab('balai_yasa')}
                      >
                        Kelola BY
                      </button>
                      <button
                        type="button"
                        className="game-btn u-p-4-8 u-fs-10"
                        disabled={balaiYasaLevel >= 5 || game.cash < balaiYasaUpgradeCost}
                        onClick={upgradeBalaiYasaSlots}
                      >
                        {balaiYasaLevel >= 5 ? 'Maks' : <>+1 Bay <PriceTag amount={balaiYasaUpgradeCost} size="xs" /></>}
                      </button>
                    </div>
                  </div>

                  {activeBalaiYasaMaint.length === 0 ? (
                    <div className="u-fs-11 u-c-muted">
                      Bay PA kosong{queuedBalaiYasaMaint.length > 0 ? ` · ${queuedBalaiYasaMaint.length} antre` : ''}
                    </div>
                  ) : (
                    <div className="u-flex u-gap-6 u-wrap">
                      {activeBalaiYasaMaint.map((t) => {
                        const hrs = Math.max(1, Math.ceil(t.timerSimSec / 3600));
                        return (
                          <div
                            key={t.id}
                            className="badge-tag mono u-c-amber-ink"
                            style={{ background: 'var(--rail-orange-soft)', border: '1px solid var(--rail-orange)' }}
                          >
                            {t.name} ({t.maintenance?.activeBalaiYasaName ?? 'BY'}) · {hrs}j
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {paAttentionTrains.length > 0 && (
                    <div className="u-grid u-gap-5">
                      {paAttentionTrains.map(({ train: t, maint }) => {
                        const paSpec = getMaintenanceTierSpec('PA', t.locoSpecId);
                        return (
                          <div
                            className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-fs-10-5"
                            key={t.id}
                            style={{
                              background:
                                  maint.pa.urgency === 'critical' || maint.pa.urgency === 'overdue'
                                    ? 'var(--vermilion-soft)'
                                    : 'var(--amber-soft)',
                              border: `1px solid ${
                            maint.pa.urgency === 'critical' || maint.pa.urgency === 'overdue'
                              ? 'var(--vermilion)'
                              : 'var(--amber)'
                          }`,
                            }}
                          >
                            <span>
                              <strong>{formatTrainServiceLabel(game, t)}</strong> ·{' '}
                              {formatMaintenanceRemaining('pa', maint)} ({Math.round(maint.pa.ratio * 100)}%)
                            </span>
                            <button
                              type="button"
                              className="game-btn primary u-p-4-8 u-fs-10"
                              onClick={() => sendToMaintenance(t.id, 'auto', undefined, 'PA')}
                            >
                              Kirim PA <PriceTag amount={paSpec.costRp} size="xs" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <label
                    className="u-row u-between u-gap-8 u-p-5-8 u-r-8 u-bg-surface-alt u-fs-10-5 u-pointer"
                    style={{ border: '1px solid var(--rule-soft)' }}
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
                  <div className="u-row u-between u-gap-8">
                    <div className="u-row u-gap-6 u-fs-12 u-fw-800">
                      <span>KERETA PENOLONG (NR · {rescueUnits.length})</span>
                      <InfoGuideButton topic="rescue" />
                    </div>
                    <span className="mono u-fs-10 u-c-muted">
                      {eligibleRescueDepots.length} Depo Besar
                    </span>
                  </div>

                  {unpaidAccidents.length > 0 && (
                    <div className="u-grid u-gap-5">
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
                            className="u-row u-between u-gap-8 u-p-6-8 u-bg-vermilion-soft u-r-8"
                            key={inc.id}
                            style={{ border: '1px solid var(--vermilion)' }}
                          >
                            <div className="u-min-w-0">
                              <strong className="u-fs-11 u-c-vermilion">
                                {kindLabel} · {inc.trainName} ({inc.totalCasualties} Korban)
                              </strong>
                              <div className="mono u-fs-9-5 u-c-ink">
                                Santunan: <PriceTag amount={inc.compensationAmount} size="xs" />
                              </div>
                            </div>
                            <div className="u-flex u-gap-4 u-shrink-0">
                              {midLat !== null && midLng !== null && (
                                <button
                                  type="button"
                                  className="game-btn u-p-4-7 u-fs-10"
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
                                className="game-btn danger u-p-4-8 u-fs-10"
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
                    <div className="u-grid u-gap-5">
                      {activeHazards.map((hz) => (
                        <div
                          className="u-row u-between u-gap-8 u-p-6-8 u-r-8 u-bg-vermilion-soft"
                          key={hz.id}
                          style={{ border: '1px solid var(--vermilion)' }}
                        >
                          <div className="u-fs-10-5">
                            <strong className="u-c-vermilion">{hz.title}</strong>
                            <div className="mono u-fs-9-5 u-c-ink">
                              Sisa {Math.max(1, Math.ceil(hz.remainingWorkSimSec / 3600))}j ·{' '}
                              {hz.assignedRescueIds.length} NR
                            </div>
                          </div>
                          {!hz.autoClearAtSimSec && (
                            <button
                              type="button"
                              className="game-btn primary u-p-4-8 u-fs-10 u-shrink-0"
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
                    <div className="u-grid u-gap-5">
                      {brokenTrains.map((bt) => {
                        const est = estimateRescueDispatch(game, bt.id);
                        const assignedRu = bt.assignedRescueUnitId
                          ? game.rescueUnits?.[bt.assignedRescueUnitId]
                          : null;
                        return (
                          <div
                            className="u-row u-between u-gap-8 u-p-6-8 u-bg-vermilion-soft u-r-8"
                            key={bt.id}
                            style={{ border: '1px solid var(--vermilion)' }}
                          >
                            <div className="u-min-w-0">
                              <strong className="u-fs-11 u-c-vermilion">
                                {bt.name} MOGOK ({Math.round(bt.delayMin ?? 0)} mnt)
                              </strong>
                              <div className="mono u-fs-9-5 u-c-ink">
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
                                className="game-btn primary u-p-4-8 u-fs-10 u-shrink-0"
                                disabled={game.cash < est.dispatchFee}
                                onClick={() => dispatchRescueUnit(bt.id)}
                              >
                                Kirim {est.rescueUnit.code} <PriceTag amount={est.dispatchFee} size="xs" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="u-grid u-gap-5">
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
                          className="u-row u-between u-gap-8 u-p-6-8 u-bg-paper u-r-8"
                          key={ru.id}
                          style={{ border: '1px solid var(--rule-soft)' }}
                        >
                          <div className="u-min-w-0">
                            <div className="u-row u-gap-6 u-fs-11">
                              <strong className="mono">{ru.code}</strong>
                              <span
                                className="mono u-fs-9 u-fw-800 u-r-4"
                                style={{
                                  padding: '1px 5px',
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
                            <div className="mono u-fs-9-5 u-c-muted">
                              Depo {homeSt?.code ?? ru.homeDepotStationId}
                              {ru.status !== 'standby' ? ` · ${curSt?.code ?? ru.currentStationId}` : ''}
                              {ru.rescuesCompleted > 0 ? ` · ${ru.rescuesCompleted}×` : ''}
                            </div>
                          </div>
                          <div className="u-row u-gap-5 u-shrink-0">
                            <button
                              type="button"
                              className="game-btn u-p-4-7 u-fs-9-5"
                              title={`Lihat rangkaian & detail ${ru.name} di peta`}
                              onClick={() => {
                                sfx.horn();
                                const geo = getRescueUnitGeoPosition(game, ru);
                                setActivePanel(null);
                                focusMapLocation(geo.lat, geo.lng, 2.2);
                                setSelectedTrainId(ru.id);
                                setFollowTrainId(ru.id);
                              }}
                            >
                              <Crosshair size={11} /> Lihat
                            </button>
                            {ru.status === 'standby' && eligibleRescueDepots.length > 1 && (
                              <SearchableSelect
                                style={{ minWidth: 126, maxWidth: 152 }}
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
                        </div>
                      );
                    })}
                  </div>

                  {eligibleRescueDepots.length > 0 && (
                    <div className="u-row u-gap-6" style={{ paddingTop: 4 }}>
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
                        className="game-btn primary u-shrink-0 u-fs-10-5 u-p-6-9"
                        disabled={!selectedRescueDepotId || game.cash < RESCUE_UNIT_PURCHASE_COST}
                        onClick={() => buyRescueUnit(selectedRescueDepotId)}
                      >
                        <Plus size={11} /> Beli NR <PriceTag amount={RESCUE_UNIT_PURCHASE_COST} size="xs" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: MASTER-DETAIL DEPO (SCALABLE FOR MANY UNLOCKED STATIONS) */}
            {tab === 'depo' && (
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
                        className={`ws-master-tile${isSelected ? ' is-selected' : ''}`}
                        aria-pressed={isSelected}
                      >
                        <div className="u-row u-between">
                          <strong className="mono u-fs-11 u-c-ink">
                            DEPO {st.code}
                          </strong>
                          <span
                            className="mono u-fs-8-5 u-fw-700"
                            style={{ color: st.stationClass === 'besar' ? 'var(--cobalt)' : 'var(--muted)' }}
                          >
                            {st.stationClass === 'besar' ? 'BESAR' : 'MNG'}
                          </span>
                        </div>
                        <div className="u-truncate u-fs-9-5 u-c-muted"
                        >
                          {st.name}
                        </div>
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
                        t.status !== 'maintenance'
                    );
                    const spareLocosHere = Object.entries(
                      game.stationLocoDepots?.[activeDepot.id] ?? {}
                    ).filter(([, qty]) => qty > 0);
                    const repairsHere = (game.locoRepairQueue ?? []).filter(
                      (j) => j.stationId === activeDepot.id
                    );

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
                            <span className="mono u-fs-10 u-c-emerald u-fw-700">
                              Maksimal
                            </span>
                          )}
                        </div>

                        {/* Stabled KA in this Depo */}
                        <div className="u-grid u-gap-5">
                          <div className="u-fs-10-5 u-fw-800 u-c-muted">
                            KA SINGGAH DI DEPO ({stabledHere.length})
                          </div>
                          {stabledHere.length === 0 ? (
                            <div className="u-fs-11 u-c-muted">
                              Tidak ada KA singgah di Depo {activeDepot.code}
                            </div>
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
                                <span
                                  key={lid}
                                  className="badge-tag mono u-bg-cobalt-soft u-c-cobalt"
                                >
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
                                sublabel: l.floodCapable
                                  ? 'Tahan Banjir'
                                  : formatRupiahCompact(l.purchasePrice),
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
                              <span className="u-fs-10 u-fw-800 u-c-muted">
                                SERVIS LOKOMOTIF AKTIF
                              </span>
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
                  <div className="game-card u-fs-11-5 u-c-muted">
                    Depo tidak ditemukan
                  </div>
                )}
                </div>
              </div>
            )}

            {/* TAB 3: MASTER-DETAIL BALAI YASA (6 CANONICAL WORKSHOPS) */}
            {tab === 'balai_yasa' && (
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
                        className={`ws-master-tile${isSelected ? ' is-selected' : ''}${by.unlocked ? ' tone-orange' : ''}`}
                        aria-pressed={isSelected}
                      >
                        <div className="u-row u-between u-gap-4">
                          <strong className="u-fs-11" style={{ color: by.unlocked ? '#b45309' : 'var(--muted)' }}>
                            {by.code}
                          </strong>
                          <span
                            className="mono u-fs-8-5 u-fw-800 u-r-4"
                            style={{ padding: '1px 5px', background: by.unlocked ? 'rgba(15,118,110,0.12)' : 'var(--surface-alt)', color: by.unlocked ? '#0f766e' : 'var(--muted)' }}
                          >
                            {by.unlocked ? 'AKTIF' : 'KUNCI'}
                          </span>
                        </div>
                        <div className="u-fs-9-5 u-c-ink u-fw-600">
                          {by.name.replace('Balai Yasa ', '')}
                        </div>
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
                      <div className="game-card highlight u-gap-9">
                        <div className="u-row u-between u-gap-8">
                          <div>
                            <div className="u-fs-13 u-fw-800 u-c-ink">
                              {activeBalaiYasa.name}
                            </div>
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
                                {balaiYasaLevel >= 5
                                  ? `Bay PA Maks (${balaiYasaSlots})`
                                  : <>+1 Bay PA <PriceTag amount={balaiYasaUpgradeCost} size="xs" /></>}
                              </button>
                            </div>

                            <div
                              className="u-grid u-gap-4 u-p-6-8 u-r-8 u-bg-paper"
                              style={{ border: '1px solid var(--rule-soft)' }}
                            >
                              <div className="mono u-fs-10 u-fw-700 u-c-muted">
                                OVERHAUL PA DI SINI ({paHere.length}) · TOTAL BAY {activeBalaiYasaMaint.length}/{balaiYasaSlots}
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
                            {corridorReady
                              ? <>Buka {activeBalaiYasa.name} <PriceTag amount={activeBalaiYasa.unlockCost} size="xs" /></>
                              : `Buka Jalur ${activeBalaiYasa.stationId} Terlebih Dahulu`}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* TAB 4: GUDANG SARANA & BELI SATUAN VISUAL */}
            {tab === 'inventory' && (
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
                    <div className="u-fs-11 u-fw-800 u-c-muted">
                      LOKOMOTIF DI GUDANG ({invCounts.locos})
                    </div>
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
                              <RealTrainUnitSvg kind="loco" specId={specId} livery="modern" view="side-card" hideBadge />
                            </div>
                            <div className="u-flex-1">
                              <div className="u-row u-gap-6">
                                <strong className="u-fs-12">{spec.code}</strong>
                                <span className="badge-tag mono u-bg-emerald u-c-white">
                                  ×{qty}
                                </span>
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
                    <div className="u-fs-11 u-fw-800 u-c-muted">
                      KERETA DI GUDANG ({invCounts.carriages})
                    </div>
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
                                <RealTrainUnitSvg kind="coach" specId={specId} livery="modern" view="side-card" hideBadge />
                              </div>
                              <div className="u-flex-1">
                                <div className="u-row u-gap-6">
                                  <DataChips items={[spec.code]} />
                                  <strong className="u-fs-11-5">{spec.name}</strong>
                                  <span className="badge-tag mono u-bg-emerald u-c-white">
                                    ×{qty}
                                  </span>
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
                                  onChange={(val) =>
                                    setTargetTrainBySpec((prev) => ({ ...prev, [specId]: val }))
                                  }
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
            )}
          </div>
    </FullpageWorkspace>
  );
}
