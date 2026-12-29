import { Lock } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { ensureBalaiYasaMap, type getAssemblySites } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { InfoGuideButton } from '../GuidebookPanel';
import { PriceTag } from '../PriceTag';
import type { GameState } from '../../sim/types';
import type { FleetBuilderState } from './fleetPanelState';

interface WorkshopPickerProps {
  game: GameState;
  builder: FleetBuilderState;
  assemblySites: ReturnType<typeof getAssemblySites>;
  activeSiteId: string;
}

/** Balai yasa tempat rangkaian jarak jauh dan barang dirakit. */
export function WorkshopPicker({ game, builder, assemblySites, activeSiteId }: WorkshopPickerProps) {
  const unlockBalaiYasa = useGameStore((s) => s.unlockBalaiYasa);
  const allBys = Object.values(ensureBalaiYasaMap(game));
  const workshop = assemblySites.find((site) => site.isWorkshop);
  return (
    <div className="game-card u-gap-6">
      <div className="u-row u-between u-gap-6">
        <strong className="u-fs-11 u-c-ink">
          Tempat merakit
        </strong>
        <InfoGuideButton topic="depo_by" />
      </div>
      <div
        className="u-grid u-gap-5"
        style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))' }}
      >
        {workshop && (
          <button
            type="button"
            className={`game-btn${workshop.id === activeSiteId ? ' primary' : ''}`}
            aria-pressed={workshop.id === activeSiteId}
            onClick={() => {
              sfx.click();
              builder.setSelectedBalaiYasaId(workshop.id);
            }}
          >
            {workshop.name}
          </button>
        )}
        {allBys.map((by) => {
          const isSelected = by.id === activeSiteId;
          const hostSt = game.stations[by.stationId];
          const hasAdjUnlocked = Object.values(game.segments).some(
            (seg) => seg.unlocked && (seg.fromId === by.stationId || seg.toId === by.stationId),
          );
          const corridorReady = Boolean(hostSt?.unlocked || hasAdjUnlocked);
          const canUnlock = !by.unlocked && corridorReady && game.cash >= by.unlockCost;
          return (
            <div
              className="u-grid u-p-6-8 u-r-8 u-gap-4 u-fs-10"
              key={by.id}
              style={{
                background: isSelected
                  ? 'var(--rail-orange-soft)'
                  : by.unlocked
                    ? 'var(--surface-alt)'
                    : 'var(--paper)',
                border: `1.5px solid ${isSelected ? 'var(--rail-orange)' : 'var(--rule-soft)'}`,
              }}
            >
              <div className="u-row u-between u-gap-4">
                <strong style={{ color: by.unlocked ? 'var(--ink)' : 'var(--muted)' }}>
                  {by.name.replace('Balai Yasa ', 'BY ')}
                </strong>
                <span className="mono u-fs-9 u-c-muted">{by.stationId}</span>
              </div>
              {by.unlocked ? (
                <button
                  type="button"
                  className={`game-btn${isSelected ? ' primary' : ''} u-p-3-6 u-fs-9-5`}
                  onClick={() => {
                    sfx.click();
                    builder.setSelectedBalaiYasaId(by.id);
                  }}
                >
                  {isSelected ? 'Dipilih' : 'Pilih'}
                </button>
              ) : (
                <button
                  type="button"
                  className="game-btn u-p-3-6 u-fs-9-5"
                  disabled={!canUnlock}
                  onClick={() => unlockBalaiYasa(by.id)}
                >
                  <Lock size={9} />{' '}
                  {corridorReady ? (
                    <>
                      Buka <PriceTag amount={by.unlockCost} size="xs" />
                    </>
                  ) : (
                    `Jalur ${by.stationId}`
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
