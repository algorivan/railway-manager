import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { FuelState, GameState } from '../../sim/types';

interface FuelTankCardProps {
  game: GameState;
  fuelRedStep: 1 | 2;
  fuel: FuelState;
  tankUpgrade: {
    isMax: boolean;
    currentLevel: number;
    maxLevel: number;
    nextLevel: number;
    addLiters: number;
    nextCapacityLiters: number;
    cost: number;
  };
}

/** Stok solar depo, harga pasar, pembelian, dan ukuran tangki. */
export function FuelTankCard({ game, fuelRedStep, fuel, tankUpgrade }: FuelTankCardProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const buyFuel = useGameStore((s) => s.buyFuel);
  const pct = Math.round((fuel.currentLiters / Math.max(1, fuel.maxCapacityLiters)) * 100);
  const spaceLeft = Math.max(0, fuel.maxCapacityLiters - fuel.currentLiters);

  return (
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
            background: pct < 20 ? 'var(--vermilion)' : pct < 50 ? 'var(--amber)' : 'var(--emerald)',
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
          const smallStep =
            fuel.maxCapacityLiters >= 300_000 ? 50_000 : fuel.maxCapacityLiters >= 120_000 ? 15_000 : 2_000;
          const medStep =
            fuel.maxCapacityLiters >= 300_000 ? 150_000 : fuel.maxCapacityLiters >= 120_000 ? 50_000 : 5_000;
          return [smallStep, medStep, spaceLeft];
        })().map((amt, idx) => {
          const buyAmt = Math.min(amt, spaceLeft);
          const cost = buyAmt * fuel.marketPricePerLiter;
          const label = idx === 2 ? 'Penuhkan' : `+${(amt / 1000).toFixed(0)}k L`;
          return (
            <button
              key={idx}
              type="button"
              data-guide="fuel-buy"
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
  );
}
