import { ArrowUpCircle } from 'lucide-react';
import { evaluateTrainMaintenance, getNextFuelTankUpgrade } from '../../sim/engine';
import { useGameStore, type DepotHubTab } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';
import type { GameState, Trainset } from '../../sim/types';
import { FuelTankCard } from './FuelTankCard';
import { TractionPowerCard } from './TractionPowerCard';
import { DepotWorkshopCard } from './DepotWorkshopCard';
import { OverhaulCard } from './OverhaulCard';
import { RescueAndIncidentsCard } from './RescueAndIncidentsCard';

interface DepotMaintenanceTabProps {
  game: GameState;
  setTab: Dispatch<SetStateAction<DepotHubTab>>;
  fuelRedStep: 1 | 2;
  setNewRescueDepotId: Dispatch<SetStateAction<string>>;
  balaiYasaSlots: number;
  balaiYasaLevel: number;
  balaiYasaUpgradeCost: number;
  activeBalaiYasaMaint: Trainset[];
  trains: Trainset[];
  newRescueDepotId: string;
}

/** Tab Perawatan: solar, antrean perawatan, kereta penolong, dan gangguan. */
export function DepotMaintenanceTab({
  game,
  setTab,
  fuelRedStep,
  setNewRescueDepotId,
  balaiYasaSlots,
  balaiYasaLevel,
  balaiYasaUpgradeCost,
  activeBalaiYasaMaint,
  trains,
  newRescueDepotId,
}: DepotMaintenanceTabProps) {
  const upgradeFuelTank = useGameStore((s) => s.upgradeFuelTank);
  const { fuel } = game;
  const priceStatus =
    fuel.marketPricePerLiter <= 11_200
      ? { label: 'MURAH', color: 'var(--emerald)' }
      : fuel.marketPricePerLiter >= 14_200
        ? { label: 'MAHAL', color: 'var(--vermilion)' }
        : { label: 'NORMAL', color: 'var(--cobalt)' };
  const tankUpgrade = getNextFuelTankUpgrade(game);
  const tankUpgradeCost = tankUpgrade.cost;
  const evaluatedTrains = trains.map((t) => ({
    train: t,
    maint: evaluateTrainMaintenance(t, game.simTimeSec),
  }));
  const maxH = Math.max(...fuel.priceHistory, 16_000);
  const minH = Math.min(...fuel.priceHistory, 9_500);

  return (
    <div className="ws-masonry">
      <FuelTankCard game={game} fuelRedStep={fuelRedStep} fuel={fuel} tankUpgrade={tankUpgrade} />

      {/* Suplai Listrik Traksi LAA 1500V DC (KRL Commuter Line) */}
      <TractionPowerCard game={game} />

      <div className={`game-card${game.tutorialStep === 5 && fuelRedStep === 1 ? ' tutorial-red-box' : ''}`}>
        {game.tutorialStep === 5 && fuelRedStep === 1 && (
          <span className="tutorial-red-tag">1. Pantau Grafik Harga Solar</span>
        )}
        <div className="u-row u-between">
          <span className="u-fs-12 u-fw-800">HARGA SOLAR INDUSTRI</span>
          <span className="mono u-fs-14 u-fw-800" style={{ color: priceStatus.color }}>
            <PriceTag amount={fuel.marketPricePerLiter} exact suffix="per L" size="xs" /> ·{' '}
            {priceStatus.label}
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
                    p <= 11_200 ? 'var(--emerald)' : p >= 14_200 ? 'var(--vermilion)' : 'var(--cobalt)',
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
          {tankUpgrade.isMax ? (
            'Tangki Maksimal (1.000.000 L)'
          ) : (
            <>
              Upgrade {(tankUpgrade.nextCapacityLiters / 1000).toLocaleString('id-ID')}k L{' '}
              <PriceTag amount={tankUpgradeCost} size="xs" />
            </>
          )}
        </button>
      </div>

      {/* Bengkel Depo P1–P12 */}
      <DepotWorkshopCard game={game} fuel={fuel} trains={trains} evaluatedTrains={evaluatedTrains} />

      {/* Overhaul PA Balai Yasa */}
      <OverhaulCard
        game={game}
        setTab={setTab}
        balaiYasaSlots={balaiYasaSlots}
        balaiYasaLevel={balaiYasaLevel}
        balaiYasaUpgradeCost={balaiYasaUpgradeCost}
        activeBalaiYasaMaint={activeBalaiYasaMaint}
        fuel={fuel}
        trains={trains}
        evaluatedTrains={evaluatedTrains}
      />

      {/* Kereta Penolong (NR), Hambatan Jalur & Insiden */}
      <RescueAndIncidentsCard
        game={game}
        setNewRescueDepotId={setNewRescueDepotId}
        trains={trains}
        newRescueDepotId={newRescueDepotId}
      />
    </div>
  );
}
