import { Zap } from 'lucide-react';
import { isElectricEmuTrain } from '../../sim/engine';
import { isExpansionUnlocked } from '../../sim/researchTree';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import type { GameState } from '../../sim/types';

interface TractionPowerCardProps {
  game: GameState;
}

/** Pemakaian listrik LAA untuk KRL. */
export function TractionPowerCard({ game }: TractionPowerCardProps) {
  const krlCount = Object.values(game.trainsets).filter((t) => isElectricEmuTrain(t)).length;
  const electrifiedUnlocked = Object.values(game.segments).filter(
    (s) => s.unlocked && s.isElectrified,
  ).length;
  const todayElecRp = Math.round(game.finance.todayElectricityCost ?? 0);
  if (krlCount === 0 && !isExpansionUnlocked(game, 'commuter_electrification')) return null;
  return (
    <div className="game-card u-gap-8" style={{ background: 'var(--surface-tint-blue)' }}>
      <div className="u-row u-between u-gap-6">
        <span className="u-iflex u-items-center u-gap-5 u-fs-12-5 u-fw-600 u-c-cobalt">
          <Zap size={14} /> LAA 1500V DC
        </span>
        <InfoGuideButton topic="krl" />
      </div>
      <div className="u-row u-between u-gap-8 u-wrap u-fs-11-5">
        <span className="u-c-ink u-fw-500">
          <strong className="mono">{krlCount}</strong> KRL ·{' '}
          <strong className="mono">{electrifiedUnlocked}</strong> petak · <strong>BY Manggarai</strong>
        </span>
        <PriceTag amount={todayElecRp} tone="cost" size="xs" />
      </div>
    </div>
  );
}
