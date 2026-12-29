import { Lock } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { StatusMark } from '../Chips';
import { InfoGuideButton } from '../GuidebookPanel';
import type { GameState } from '../../sim/types';
import type { FleetBuilderState } from './fleetPanelState';
import type { KrlDepotDef } from '../../sim/facilities';

interface KrlDepotPickerProps {
  game: GameState;
  builder: FleetBuilderState;
  krlDepotCatalog: KrlDepotDef[];
  unlockedKrlDeps: KrlDepotDef[];
  activeKrlDepId: string;
}

/** Depo KRL tempat rangkaian KRL dirakit. */
export function KrlDepotPicker({
  game,
  builder,
  krlDepotCatalog,
  unlockedKrlDeps,
  activeKrlDepId,
}: KrlDepotPickerProps) {
  return (
    <div className="game-card u-gap-6" style={{ borderColor: 'rgba(2, 132, 199, 0.35)' }}>
      <div className="u-row u-between u-gap-6">
        <strong className="u-fs-11 u-c-sky-ink">
          DEPO KRL KHUSUS ({unlockedKrlDeps.length}/{krlDepotCatalog.length} AKTIF)
        </strong>
        <InfoGuideButton topic="krl" />
      </div>
      {unlockedKrlDeps.length === 0 && (
        <div className="u-fs-10 u-fw-700 u-c-vermilion">
          Buka minimal 1 Stasiun Depo KRL (MRI / DP / BKD) untuk merakit KRL.
        </div>
      )}
      <div
        className="u-grid u-gap-6"
        style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}
      >
        {krlDepotCatalog.map((dep) => {
          const unlocked = Boolean(game.stations[dep.stationId]?.unlocked);
          const isSelected = unlocked && dep.stationId === activeKrlDepId;
          return (
            <button
              className="u-grid u-p-8-10 u-gap-4 u-fs-10 u-text-left"
              key={dep.stationId}
              type="button"
              disabled={!unlocked}
              onClick={() => {
                if (!unlocked) return;
                sfx.click();
                builder.setSelectedKrlDepotId(dep.stationId);
              }}
              style={{
                borderRadius: 9,
                background: isSelected
                  ? 'rgba(2, 132, 199, 0.14)'
                  : unlocked
                    ? 'var(--surface-alt)'
                    : 'var(--paper)',
                border: `1.5px solid ${isSelected ? '#0284c7' : 'var(--rule-soft)'}`,
                cursor: unlocked ? 'pointer' : 'not-allowed',
                touchAction: 'manipulation',
                opacity: unlocked ? 1 : 0.72,
                fontFamily: 'inherit',
              }}
            >
              <div className="u-row u-between u-gap-4">
                <strong style={{ color: unlocked ? 'var(--ink)' : 'var(--muted)' }}>{dep.name}</strong>
                <span className="mono u-fs-9 u-c-muted">{dep.stationId}</span>
              </div>
              {unlocked ? (
                <span
                  className="u-fs-9-5 u-fw-800"
                  style={{ color: isSelected ? '#0284c7' : 'var(--muted)' }}
                >
                  {isSelected ? (
                    <>
                      <StatusMark ok size={10} /> Dipilih
                    </>
                  ) : (
                    'Pilih Depo KRL'
                  )}
                </span>
              ) : (
                <span className="u-iflex u-fs-9-5 u-c-muted u-fw-700 u-items-center u-gap-3">
                  <Lock size={9} /> Buka Stasiun {dep.stationId}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
