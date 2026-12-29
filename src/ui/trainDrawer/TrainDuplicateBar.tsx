import { Copy, Minus, Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { getBatchTrainsetBuildCostBreakdown } from '../../sim/engine';
import { isCarriageUnlockedByResearch, isLocoUnlockedByResearch } from '../../sim/researchTree';
import type { GameState, Trainset } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';

interface TrainDuplicateBarProps {
  game: GameState;
  train: Trainset;
  setShowDuplicateBar: Dispatch<SetStateAction<boolean>>;
  dupQty: number;
  setDupQty: Dispatch<SetStateAction<number>>;
}

/** Jumlah dan harga saat menduplikat rangkaian. */
export function TrainDuplicateBar({
  game,
  train,
  setShowDuplicateBar,
  dupQty,
  setDupQty,
}: TrainDuplicateBarProps) {
  const duplicateTrainset = useGameStore((s) => s.duplicateTrainset);
  const dupCost = getBatchTrainsetBuildCostBreakdown(game, train.locoSpecId, train.carriageSpecIds, dupQty);
  const dupHasLocked =
    !isLocoUnlockedByResearch(game, train.locoSpecId) ||
    train.carriageSpecIds.some((cid) => !isCarriageUnlockedByResearch(game, cid));
  const canAfford = game.cash >= dupCost.cashCost;
  return (
    <div
      className="u-row u-between u-gap-6 u-wrap u-mt-6 u-p-6-8 u-bg-surface-alt u-r-8"
      style={{ border: '1px solid var(--cobalt)' }}
    >
      <div className="u-row u-gap-5">
        <div
          className="u-iflex u-items-center u-gap-2 u-p-2 u-bg-surface"
          role="group"
          aria-label="Jumlah duplikat trainset"
          style={{ border: '1px solid var(--rule)', borderRadius: 6 }}
        >
          <button
            type="button"
            className="game-btn u-p-2-5"
            style={{ minHeight: 22 }}
            aria-label="Kurangi jumlah duplikat"
            disabled={dupQty <= 1}
            onClick={() => {
              sfx.click();
              setDupQty((q) => Math.max(1, q - 1));
            }}
          >
            <Minus size={10} />
          </button>
          <span className="mono u-text-center u-fs-10-5 u-fw-800" style={{ minWidth: 22 }}>
            {dupQty}×
          </span>
          <button
            type="button"
            className="game-btn u-p-2-5"
            style={{ minHeight: 22 }}
            aria-label="Tambah jumlah duplikat"
            disabled={dupQty >= 10}
            onClick={() => {
              sfx.click();
              setDupQty((q) => Math.min(10, q + 1));
            }}
          >
            <Plus size={10} />
          </button>
        </div>
        <PriceTag
          amount={dupCost.cashCost}
          label={dupCost.cashCost === 0 ? 'Rp 0' : undefined}
          tone={dupCost.cashCost === 0 ? 'free' : 'price'}
          size="xs"
        />
      </div>
      <button
        type="button"
        className="game-btn primary u-p-4-8 u-fs-10"
        disabled={dupHasLocked || !canAfford}
        onClick={() => {
          const created = duplicateTrainset(train.id, dupQty);
          if (created) {
            setShowDuplicateBar(false);
            setDupQty(1);
          }
        }}
      >
        <Copy size={10} />{' '}
        {dupHasLocked ? 'Sarana Terkunci' : !canAfford ? 'Kas Kurang' : `Duplikat ${dupQty}×`}
      </button>
    </div>
  );
}
