export interface TrainLabelInput {
  id: string;
  anchorX: number;
  anchorY: number;
  width: number;
  height: number;
  /** Lower value gets placed closest to the locomotive (0 = selected/followed, 1 = alert, 2 = normal) */
  priority: number;
}

export interface TrainLabelPlacement {
  id: string;
  x: number;
  /** Bottom-center Y coordinate (matches Pixi Text anchor 0.5, 1) */
  y: number;
  anchorX: number;
  anchorY: number;
  displaced: boolean;
}

interface PlacedBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Resolves overlapping floating train badges in world space by deterministically
 * stacking colliding labels upward so every overlapping train remains readable
 * and individually clickable.
 */
export function resolveTrainLabelPositions(
  inputs: TrainLabelInput[],
  invScale: number
): TrainLabelPlacement[] {
  if (inputs.length === 0) return [];

  const baseOffsetY = 9 * invScale;
  const padX = 6 * invScale;
  const padY = 3 * invScale;
  const minW = 32 * invScale;
  const minH = 12 * invScale;
  const gapY = 0.5 * invScale;

  // Deterministic order prevents vertical flickering when trains cross or sit stacked at a station
  const sorted = [...inputs].sort(
    (a, b) => a.priority - b.priority || a.id.localeCompare(b.id)
  );

  const placedBoxes: PlacedBox[] = [];
  const results: TrainLabelPlacement[] = [];

  for (const item of sorted) {
    const boxW = Math.max(item.width, minW) + padX;
    const boxH = Math.max(item.height, minH) + padY;
    const x = item.anchorX;
    const defaultY = item.anchorY - baseOffsetY;
    let y = defaultY;
    const left = x - boxW * 0.5;
    const right = x + boxW * 0.5;

    for (let iter = 0; iter < 32; iter++) {
      const top = y - boxH;
      const bottom = y;
      let highestBlockingTop: number | null = null;

      for (const box of placedBoxes) {
        const overlapX = left < box.right && right > box.left;
        const overlapY = top < box.bottom && bottom > box.top;
        if (overlapX && overlapY) {
          if (highestBlockingTop === null || box.top < highestBlockingTop) {
            highestBlockingTop = box.top;
          }
        }
      }

      if (highestBlockingTop === null) break;
      y = highestBlockingTop - gapY;
    }

    placedBoxes.push({
      left,
      right,
      top: y - boxH,
      bottom: y,
    });

    results.push({
      id: item.id,
      x,
      y,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      displaced: defaultY - y > 4 * invScale,
    });
  }

  return results;
}
