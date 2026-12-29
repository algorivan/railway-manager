import { useEffect, useMemo, useState } from 'react';
import { Fuel } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  ensureBalaiYasaMap,
  getBalaiYasaSlotLevel,
  getBalaiYasaSlots,
  getBalaiYasaUpgradeCost,
  getDepotInventoryCount,
} from '../sim/engine';
import { stationHasMapDepot } from '../sim/facilities';
import { useGameStore, type DepotHubTab } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import { InfoGuideButton } from './GuidebookPanel';
import { FullpageWorkspace } from './FullpageWorkspace';
import { PanelSideGuide } from './PanelSideGuide';
import { PriceTag } from './PriceTag';
import { DepotMaintenanceTab } from './depot/DepotMaintenanceTab';
import { DepotLocationsTab } from './depot/DepotLocationsTab';
import { BalaiYasaTab } from './depot/BalaiYasaTab';
import { DepotInventoryTab } from './depot/DepotInventoryTab';

export function DepotFuelPanel() {
  const game = usePacedGame();
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const depotInitialTab = useGameStore((s) => s.depotInitialTab);
  const depotInitialTargetId = useGameStore((s) => s.depotInitialTargetId);
  const clearDepotInitialState = useGameStore((s) => s.clearDepotInitialState);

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
      .filter(
        (st) =>
          !st.isJunctionNode &&
          ((st.unlocked && stationHasMapDepot(st)) ||
            (activeStabledDepotIds.has(st.id) && stationHasMapDepot(st))),
      )
      .sort((a, b) => {
        if (a.stationClass !== b.stationClass) {
          return a.stationClass === 'besar' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [game]);

  if (!game) return null;
  const balaiYasaSlots = getBalaiYasaSlots(game);
  const balaiYasaLevel = getBalaiYasaSlotLevel(game);
  const balaiYasaUpgradeCost = getBalaiYasaUpgradeCost(game);
  const trains = Object.values(game.trainsets);
  const activeBalaiYasaMaint = trains.filter(
    (t) => t.status === 'maintenance' && t.maintenance?.activeServiceFacility === 'balai_yasa',
  );
  const invCounts = getDepotInventoryCount(game);

  const unlockedByCount = balaiYasaList.filter((by) => by.unlocked).length;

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
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>
            KRL
          </button>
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
          <DepotMaintenanceTab
            game={game}
            setTab={setTab}
            fuelRedStep={fuelRedStep}
            setNewRescueDepotId={setNewRescueDepotId}
            balaiYasaSlots={balaiYasaSlots}
            balaiYasaLevel={balaiYasaLevel}
            balaiYasaUpgradeCost={balaiYasaUpgradeCost}
            activeBalaiYasaMaint={activeBalaiYasaMaint}
            trains={trains}
            newRescueDepotId={newRescueDepotId}
          />
        )}

        {/* TAB 2: MASTER-DETAIL DEPO (SCALABLE FOR MANY UNLOCKED STATIONS) */}
        {tab === 'depo' && (
          <DepotLocationsTab
            game={game}
            deployLocoId={deployLocoId}
            setDeployLocoId={setDeployLocoId}
            depotSearch={depotSearch}
            setDepotSearch={setDepotSearch}
            depotClassFilter={depotClassFilter}
            setDepotClassFilter={setDepotClassFilter}
            setSelectedDepotId={setSelectedDepotId}
            trains={trains}
            selectedDepotId={selectedDepotId}
            depotStations={depotStations}
          />
        )}

        {/* TAB 3: MASTER-DETAIL BALAI YASA (6 CANONICAL WORKSHOPS) */}
        {tab === 'balai_yasa' && (
          <BalaiYasaTab
            game={game}
            byFilter={byFilter}
            setByFilter={setByFilter}
            setSelectedById={setSelectedById}
            balaiYasaList={balaiYasaList}
            balaiYasaSlots={balaiYasaSlots}
            balaiYasaLevel={balaiYasaLevel}
            balaiYasaUpgradeCost={balaiYasaUpgradeCost}
            activeBalaiYasaMaint={activeBalaiYasaMaint}
            unlockedByCount={unlockedByCount}
            selectedById={selectedById}
          />
        )}

        {/* TAB 4: GUDANG SARANA & BELI SATUAN VISUAL */}
        {tab === 'inventory' && (
          <DepotInventoryTab
            game={game}
            targetTrainBySpec={targetTrainBySpec}
            setTargetTrainBySpec={setTargetTrainBySpec}
            trains={trains}
            invCounts={invCounts}
          />
        )}
      </div>
    </FullpageWorkspace>
  );
}
