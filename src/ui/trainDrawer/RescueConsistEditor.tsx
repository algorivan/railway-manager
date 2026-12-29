import { Check, Plus } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { RESCUE_EDITABLE_CARRIAGE_IDS, RESCUE_EDITABLE_LOCO_IDS } from '../../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../../sim/javaData';
import type { LiveryStyle, RescueUnit } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import type { TrainsetEditDraft } from './TrainsetEditor';
import type { Dispatch, SetStateAction } from 'react';

const RESCUE_LIVERY_OPTIONS: Array<{ id: LiveryStyle; label: string }> = [
  { id: 'vintage', label: 'Kuning NR' },
  { id: 'modern', label: 'Modern' },
  { id: 'stainless', label: 'Stainless' },
  { id: 'plain', label: 'Polos' },
];

interface RescueConsistEditorProps {
  editDraft: TrainsetEditDraft;
  setEditDraft: Dispatch<SetStateAction<TrainsetEditDraft | null>>;
  rescueUnit: RescueUnit;
}

/** Mengubah nama dan susunan kereta penolong. */
export function RescueConsistEditor({ editDraft, setEditDraft, rescueUnit }: RescueConsistEditorProps) {
  const updateRescueUnit = useGameStore((s) => s.updateRescueUnit);
  const addDraftCarriage = (specId: string) => {
    if (!editDraft || editDraft.carriageSpecIds.length >= 5) return;
    sfx.click();
    setEditDraft({
      ...editDraft,
      carriageSpecIds: [...editDraft.carriageSpecIds, specId],
    });
  };
  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft || editDraft.carriageSpecIds.length === 0) return;
    sfx.click();
    updateRescueUnit(rescueUnit.id, {
      name: editDraft.name.trim() || rescueUnit.name,
      livery: editDraft.livery,
      locoSpecId: editDraft.locoSpecId,
      carriageSpecIds: editDraft.carriageSpecIds,
    });
    setEditDraft(null);
  };

  return (
    <form className="tsd-editor" onSubmit={handleSaveEditor}>
      <label className="tsd-editor-field">
        <span className="tsd-control-label">Nama rangkaian evakuasi</span>
        <input
          type="text"
          className="game-input"
          maxLength={32}
          value={editDraft.name}
          onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
        />
      </label>

      <div>
        <span className="tsd-control-label">Lokomotif penarik</span>
        <div className="tsd-rescue-chip-grid">
          {RESCUE_EDITABLE_LOCO_IDS.map((lid) => {
            const lSpec = LOCO_CATALOG[lid];
            if (!lSpec) return null;
            const active = editDraft.locoSpecId === lid;
            return (
              <button
                key={lid}
                type="button"
                className={`game-btn${active ? ' primary' : ''}`}
                onClick={() => {
                  sfx.click();
                  setEditDraft({ ...editDraft, locoSpecId: lid });
                }}
              >
                {lSpec.code}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="tsd-control-label">Livery rangkaian</span>
        <div className="tsd-rescue-chip-grid">
          {RESCUE_LIVERY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`game-btn${editDraft.livery === opt.id ? ' primary' : ''}`}
              onClick={() => {
                sfx.click();
                setEditDraft({ ...editDraft, livery: opt.id });
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="tsd-editor-row-head">
          <span className="tsd-control-label" style={{ marginBottom: 0 }}>
            Tambah sarana penolong
          </span>
          <span className="ops-chip mono">{editDraft.carriageSpecIds.length}/5 unit</span>
        </div>
        <div className="tsd-rescue-chip-grid">
          {RESCUE_EDITABLE_CARRIAGE_IDS.map((cid) => {
            const rSpec = MAINTENANCE_RESCUE_CATALOG[cid];
            const cSpec = CARRIAGE_CATALOG[cid];
            const code = rSpec?.code ?? cSpec?.code ?? cid;
            return (
              <button
                key={cid}
                type="button"
                className="game-btn"
                disabled={editDraft.carriageSpecIds.length >= 5}
                onClick={() => addDraftCarriage(cid)}
              >
                <Plus size={10} /> {code}
              </button>
            );
          })}
        </div>
      </div>

      <div className="tsd-control-row">
        <button
          type="button"
          className="game-btn u-flex-1"
          onClick={() => {
            sfx.click();
            setEditDraft(null);
          }}
        >
          Batal
        </button>
        <button type="submit" className="game-btn primary u-flex-1">
          <Check size={11} /> Simpan
        </button>
      </div>
    </form>
  );
}
