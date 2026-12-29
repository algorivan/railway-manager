import { RotateCcw, Trash2, Zap } from 'lucide-react';
import type { CustomStationEmplasemenOverride } from '../../sim/mapOverrides';
import { useGameStore } from '../../store/useGameStore';
import type { GameState, Station } from '../../sim/types';
import type { StationVduLayout } from './useStationVduLayout';

interface VduStationPanelProps {
  game: GameState;
  layout: StationVduLayout;
  station: Station;
  mutateLayout: (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved?: boolean,
    pushUndo?: boolean,
  ) => void;
}

/** Nama, kelas, dan data stasiun. */
export function VduStationPanel({ game, layout, station, mutateLayout }: VduStationPanelProps) {
  const { incidentSegments, layoutOvr, isCustomStation } = layout;
  const closeStationVdu = useGameStore((s) => s.closeStationVdu);
  const updateStationOverride = useGameStore((s) => s.updateStationOverride);
  const resetStationToDefault = useGameStore((s) => s.resetStationToDefault);
  const deleteCustomStation = useGameStore((s) => s.deleteCustomStation);
  const setTrackEditorTool = useGameStore((s) => s.setTrackEditorTool);
  const selectEditorSegment = useGameStore((s) => s.selectEditorSegment);

  return (
    <div className="te-tab-body">
      <div className="te-card">
        <div className="te-card-head">
          <span className="te-card-title">Identitas Stasiun</span>
          {layoutOvr.angleDegOverride !== undefined && (
            <button
              type="button"
              className="te-mini-btn"
              onClick={() =>
                mutateLayout((draft) => {
                  delete draft.angleDegOverride;
                  return draft;
                })
              }
            >
              Auto Sudut
            </button>
          )}
        </div>
        <div className="te-card-body">
          <div className="te-field-grid">
            <label className="te-field">
              <span>Nama</span>
              <input
                type="text"
                value={station.name}
                onChange={(e) => updateStationOverride(station.id, { name: e.target.value }, false)}
              />
            </label>
            <label className="te-field">
              <span>Kode</span>
              <input
                type="text"
                maxLength={6}
                value={station.code}
                onChange={(e) =>
                  updateStationOverride(station.id, { code: e.target.value.toUpperCase() }, false)
                }
              />
            </label>
          </div>

          {!station.isDepotOnly && (
            <div className="te-field">
              <span>Kelas</span>
              <div className="te-seg-control">
                {(
                  [
                    ['kecil', 'Kecil'],
                    ['menengah', 'Menengah'],
                    ['besar', 'Besar'],
                  ] as const
                ).map(([cls, lbl]) => (
                  <button
                    key={cls}
                    type="button"
                    className={station.stationClass === cls ? 'active' : ''}
                    onClick={() => updateStationOverride(station.id, { stationClass: cls }, true)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="te-field">
            <span>
              Sudut Peta:{' '}
              {layoutOvr.angleDegOverride !== undefined
                ? `${Math.round(layoutOvr.angleDegOverride)}°`
                : 'Otomatis'}
            </span>
            <input
              type="range"
              min={-90}
              max={90}
              step={1}
              value={layoutOvr.angleDegOverride ?? 0}
              onChange={(e) =>
                mutateLayout((draft) => ({
                  ...draft,
                  angleDegOverride: Number(e.target.value),
                }))
              }
            />
          </label>

          {incidentSegments.length > 0 && (
            <div className="te-throat-list">
              <div className="te-mini-heading">Segmen Terhubung</div>
              <div className="te-pill-wrap">
                {incidentSegments.map((seg) => {
                  const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
                  const other = game.stations[otherId];
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      className="te-track-pill"
                      onClick={() => {
                        closeStationVdu();
                        setTrackEditorTool('reshape');
                        selectEditorSegment(seg.id);
                      }}
                    >
                      <span>{other?.code ?? otherId}</span>
                      <span>{seg.isDoubleTrack ? '2T' : '1T'}</span>
                      {seg.isElectrified && <Zap size={10} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="te-action-row">
        <button type="button" className="te-btn-ghost" onClick={() => resetStationToDefault(station.id)}>
          <RotateCcw size={12} /> Reset
        </button>
        <button
          type="button"
          className="te-btn-danger"
          onClick={() => {
            closeStationVdu();
            deleteCustomStation(station.id);
          }}
          title={isCustomStation ? 'Hapus stasiun' : 'Hapus dari peta'}
        >
          <Trash2 size={12} /> Hapus
        </button>
      </div>
    </div>
  );
}
