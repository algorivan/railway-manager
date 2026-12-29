import { ArrowRight, ArrowRightLeft, Trash2, X } from 'lucide-react';
import {
  ALL_TRAIN_SERVICE_CATEGORIES,
  type CustomEmplasemenPlatformSpec,
  type CustomEmplasemenSignalSpec,
  type CustomEmplasemenTrackSpec,
  type CustomEmplasemenWeselSpec,
  type CustomStationEmplasemenOverride,
} from '../../sim/mapOverrides';
import { type SelectedEmplasemenItem, useGameStore } from '../../store/useGameStore';
import { SERVICE_META, TRACK_ROLE_META, WESEL_KIND_META, clamp } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';

interface VduItemInspectorProps {
  layout: StationVduLayout;
  selectedItem: SelectedEmplasemenItem | null;
  mutateLayout: (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved?: boolean,
    pushUndo?: boolean,
  ) => void;
  mutateActiveDeck: (
    mutator: (bucket: {
      tracks: CustomEmplasemenTrackSpec[];
      platforms: CustomEmplasemenPlatformSpec[];
      wesels: CustomEmplasemenWeselSpec[];
      signals: CustomEmplasemenSignalSpec[];
    }) => void,
    pushUndo?: boolean,
  ) => void;
  deleteSelectedItem: () => void;
}

/** Pilihan cepat untuk elemen yang dipilih. */
export function VduItemInspector({
  layout,
  selectedItem,
  mutateLayout,
  mutateActiveDeck,
  deleteSelectedItem,
}: VduItemInspectorProps) {
  const {
    effectiveDeck,
    activeTracks,
    activePlatforms,
    activeWesels,
    activeSignals,
    activeDeckPassengerTrackNos,
  } = layout;
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const sortedTracks = [...activeTracks].sort((a, b) => a.slotIndex - b.slotIndex);
  const trackLabelForSlot = (slot: number): string => {
    const hit = sortedTracks.find((t) => Math.abs(t.slotIndex - slot) < 0.08);
    return hit ? hit.label : `S${slot.toFixed(1)}`;
  };
  if (!selectedItem) return null;

  if (selectedItem.kind === 'ramp') {
    return (
      <div className="vdu-float-inspector">
        <div className="vdu-fi-head">
          <span className="vdu-fi-badge is-orange">RAMP</span>
          <strong>WESEL GMR→LT.1</strong>
          <span className="vdu-fi-pill mono">SEG_CKI_MRI</span>
          <span className="vdu-fi-pill mono">J1–J2</span>
        </div>
        <div className="vdu-fi-controls">
          <button
            type="button"
            className="vdu-opt-btn is-danger"
            onClick={() => {
              mutateLayout((draft) => ({
                ...draft,
                upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
              }));
              setSelectedEmplasemenItem(null);
            }}
          >
            <Trash2 size={12} /> Hapus Ramp
          </button>
          <button type="button" className="vdu-opt-btn" onClick={() => setSelectedEmplasemenItem(null)}>
            <X size={12} />
          </button>
        </div>
      </div>
    );
  }

  if (selectedItem.deck !== effectiveDeck) return null;

  if (selectedItem.kind === 'track') {
    const trk = activeTracks[selectedItem.index];
    if (!trk) return null;
    const curLenPct = Math.round((trk.lengthFactor ?? 1.0) * 100);
    return (
      <div className="vdu-float-inspector">
        <div className="vdu-fi-head">
          <span className="vdu-fi-badge">JALUR</span>
          <input
            type="text"
            className="vdu-fi-input"
            value={trk.label}
            onChange={(e) =>
              mutateActiveDeck((b) => {
                if (b.tracks[selectedItem.index]) b.tracks[selectedItem.index].label = e.target.value;
              })
            }
          />
          <span className="vdu-fi-pill mono">S{trk.slotIndex.toFixed(1)}</span>
        </div>
        <div className="vdu-fi-controls">
          <div className="vdu-fi-group">
            {TRACK_ROLE_META.map((rm) => (
              <button
                key={rm.id}
                type="button"
                className={`vdu-opt-btn ${trk.role === rm.id ? 'is-active' : ''}`}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    const t = b.tracks[selectedItem.index];
                    if (!t) return;
                    t.role = rm.id;
                    if (rm.id === 'mainline') t.connectsAt = 'both';
                  })
                }
              >
                {rm.short}
              </button>
            ))}
          </div>
          {trk.role !== 'mainline' && (
            <>
              <div className="vdu-fi-group">
                <button
                  type="button"
                  className="vdu-opt-btn"
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      const t = b.tracks[selectedItem.index];
                      if (t) {
                        t.lengthFactor = Number(clamp((t.lengthFactor ?? 1.0) - 0.1, 0.35, 1.45).toFixed(2));
                      }
                    })
                  }
                >
                  −
                </button>
                <span className="vdu-fi-pill mono">{curLenPct}%</span>
                <button
                  type="button"
                  className="vdu-opt-btn"
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      const t = b.tracks[selectedItem.index];
                      if (t) {
                        t.lengthFactor = Number(clamp((t.lengthFactor ?? 1.0) + 0.1, 0.35, 1.45).toFixed(2));
                      }
                    })
                  }
                >
                  +
                </button>
              </div>
              <div className="vdu-fi-group">
                {(
                  [
                    ['left', 'Kiri'],
                    ['both', 'Tembus'],
                    ['right', 'Kanan'],
                  ] as const
                ).map(([ev, lbl]) => (
                  <button
                    key={ev}
                    type="button"
                    className={`vdu-opt-btn ${trk.connectsAt === ev ? 'is-orange' : ''}`}
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        if (b.tracks[selectedItem.index]) b.tracks[selectedItem.index].connectsAt = ev;
                      })
                    }
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="vdu-fi-group">
            {SERVICE_META.map((svc) => {
              const curAllowed = trk.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
              const on = curAllowed.includes(svc.id);
              return (
                <button
                  key={svc.id}
                  type="button"
                  className={`vdu-opt-btn ${on ? 'is-green' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      const t = b.tracks[selectedItem.index];
                      if (!t) return;
                      const base = t.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
                      t.allowedServices = on ? base.filter((x) => x !== svc.id) : [...base, svc.id];
                    })
                  }
                >
                  {svc.short}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="vdu-opt-btn is-danger"
            disabled={activeTracks.length <= 1}
            onClick={deleteSelectedItem}
          >
            <Trash2 size={12} /> Hapus
          </button>
        </div>
      </div>
    );
  }

  if (selectedItem.kind === 'wesel') {
    const w = activeWesels[selectedItem.index];
    if (!w) return null;
    return (
      <div className="vdu-float-inspector">
        <div className="vdu-fi-head">
          <span className="vdu-fi-badge">{w.id}</span>
          <span className="vdu-fi-pill mono">{trackLabelForSlot(w.fromSlot)}</span>
          <ArrowRight size={12} />
          <span className="vdu-fi-pill mono">{trackLabelForSlot(w.toSlot)}</span>
        </div>
        <div className="vdu-fi-controls">
          <div className="vdu-fi-group">
            {WESEL_KIND_META.map((km) => (
              <button
                key={km.id}
                type="button"
                className={`vdu-opt-btn ${w.kind === km.id ? 'is-active' : ''}`}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    if (b.wesels[selectedItem.index]) b.wesels[selectedItem.index].kind = km.id;
                  })
                }
              >
                {km.short}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="vdu-opt-btn"
            onClick={() =>
              mutateActiveDeck((b) => {
                const cur = b.wesels[selectedItem.index];
                if (!cur) return;
                const ts = cur.fromSlot;
                cur.fromSlot = cur.toSlot;
                cur.toSlot = ts;
                const ta = cur.fromAlongRatio;
                cur.fromAlongRatio = cur.toAlongRatio;
                cur.toAlongRatio = ta;
              })
            }
          >
            <ArrowRightLeft size={12} /> Tukar A ↔ B
          </button>
          <button type="button" className="vdu-opt-btn is-danger" onClick={deleteSelectedItem}>
            <Trash2 size={12} /> Hapus
          </button>
        </div>
      </div>
    );
  }

  if (selectedItem.kind === 'platform') {
    const p = activePlatforms[selectedItem.index];
    if (!p) return null;
    return (
      <div className="vdu-float-inspector">
        <div className="vdu-fi-head">
          <span className="vdu-fi-badge is-orange">PERON {selectedItem.index + 1}</span>
          <span className="vdu-fi-pill mono">S{p.slotCenter.toFixed(1)}</span>
          <span className="vdu-fi-pill mono">{Math.round((p.lengthFactor ?? 0.9) * 100)}%</span>
        </div>
        <div className="vdu-fi-controls">
          <div className="vdu-fi-group">
            <button
              type="button"
              className={`vdu-opt-btn ${p.kind === 'island' ? 'is-orange' : ''}`}
              onClick={() =>
                mutateActiveDeck((b) => {
                  if (b.platforms[selectedItem.index]) b.platforms[selectedItem.index].kind = 'island';
                })
              }
            >
              Pulau
            </button>
            <button
              type="button"
              className={`vdu-opt-btn ${p.kind === 'side' ? 'is-orange' : ''}`}
              onClick={() =>
                mutateActiveDeck((b) => {
                  if (b.platforms[selectedItem.index]) b.platforms[selectedItem.index].kind = 'side';
                })
              }
            >
              Sisi
            </button>
          </div>
          <div className="vdu-fi-group">
            <button
              type="button"
              className="vdu-opt-btn"
              onClick={() =>
                mutateActiveDeck((b) => {
                  const pl = b.platforms[selectedItem.index];
                  if (pl) pl.widthFactor = Number(Math.max(0.25, pl.widthFactor - 0.08).toFixed(2));
                })
              }
            >
              Lebar −
            </button>
            <button
              type="button"
              className="vdu-opt-btn"
              onClick={() =>
                mutateActiveDeck((b) => {
                  const pl = b.platforms[selectedItem.index];
                  if (pl) pl.widthFactor = Number(Math.min(1.3, pl.widthFactor + 0.08).toFixed(2));
                })
              }
            >
              Lebar +
            </button>
          </div>
          <div className="vdu-fi-group">
            {activeDeckPassengerTrackNos.map((tn) => {
              const on = p.servesTracks.includes(tn);
              return (
                <button
                  key={tn}
                  type="button"
                  className={`vdu-opt-btn ${on ? 'is-green' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      const pl = b.platforms[selectedItem.index];
                      if (!pl) return;
                      pl.servesTracks = on
                        ? pl.servesTracks.filter((x) => x !== tn)
                        : [...pl.servesTracks, tn].sort((a, c) => a - c);
                    })
                  }
                >
                  J{tn}
                </button>
              );
            })}
          </div>
          <button type="button" className="vdu-opt-btn is-danger" onClick={deleteSelectedItem}>
            <Trash2 size={12} /> Hapus
          </button>
        </div>
      </div>
    );
  }

  if (selectedItem.kind === 'signal') {
    const sig = activeSignals[selectedItem.index];
    if (!sig) return null;
    return (
      <div className="vdu-float-inspector">
        <div className="vdu-fi-head">
          <span className="vdu-fi-badge is-red">SINYAL</span>
          <input
            type="text"
            className="vdu-fi-input"
            value={sig.label}
            onChange={(e) =>
              mutateActiveDeck((b) => {
                if (b.signals[selectedItem.index]) b.signals[selectedItem.index].label = e.target.value;
              })
            }
          />
        </div>
        <div className="vdu-fi-controls">
          <div className="vdu-fi-group">
            {(
              [
                ['starter', 'SK'],
                ['home', 'SM'],
                ['shunt', 'SL'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`vdu-opt-btn ${sig.kind === k ? 'is-active' : ''}`}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    if (b.signals[selectedItem.index]) b.signals[selectedItem.index].kind = k;
                  })
                }
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="vdu-opt-btn"
            onClick={() =>
              mutateActiveDeck((b) => {
                const s = b.signals[selectedItem.index];
                if (s) s.facingSign = s.facingSign === 1 ? -1 : 1;
              })
            }
          >
            <ArrowRightLeft size={12} /> Arah
          </button>
          <button type="button" className="vdu-opt-btn is-danger" onClick={deleteSelectedItem}>
            <Trash2 size={12} /> Hapus
          </button>
        </div>
      </div>
    );
  }
  return null;
}
