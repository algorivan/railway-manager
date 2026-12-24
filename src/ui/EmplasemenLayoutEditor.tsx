import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Crosshair,
  Eye,
  GitBranch,
  Layers,
  LayoutGrid,
  Maximize2,
  Move,
  Plus,
  RotateCcw,
  Shield,
  Spline,
  TrafficCone,
  Trash2,
  Warehouse,
  Waypoints,
} from 'lucide-react';
import {
  ALL_TRAIN_SERVICE_CATEGORIES,
  getActiveMapOverrides,
  type CustomEmplasemenPlatformSpec,
  type CustomEmplasemenSignalSpec,
  type CustomEmplasemenTrackSpec,
  type CustomEmplasemenWeselSpec,
  type CustomIntegratedDepotSpec,
  type CustomStationEmplasemenOverride,
} from '../sim/mapOverrides';
import { getStationPlatformCount, isDoubleTrackStation } from '../sim/engine';
import { getStationFreightTerminal } from '../sim/freight';
import type {
  StationAccessPolicy,
  StationTrackRoutingRule,
  TrainServiceCategory,
} from '../sim/types';
import { resolveStationLayoutConfig } from '../game/stationLayoutConfig';
import { useGameStore } from '../store/useGameStore';

type EmplasemenSubTab = 'general' | 'policy' | 'tracks_platforms' | 'wesel_signals';

const SERVICE_META: Array<{ id: TrainServiceCategory; label: string; short: string }> = [
  { id: 'intercity', label: 'KA Jarak Jauh', short: 'KAJJ' },
  { id: 'commuter', label: 'KRL Commuter', short: 'KRL' },
  { id: 'freight', label: 'KA Barang', short: 'BRG' },
];

const TRACK_ROLE_META: Array<{ id: CustomEmplasemenTrackSpec['role']; short: string }> = [
  { id: 'mainline', short: 'Utama' },
  { id: 'passing_loop', short: 'Loop' },
  { id: 'dead_end', short: 'Buntu' },
  { id: 'depot_siding', short: 'Depo' },
  { id: 'freight_siding', short: 'Kargo' },
  { id: 'balai_yasa_siding', short: 'BY' },
];

const WESEL_KIND_META: Array<{ id: CustomEmplasemenWeselSpec['kind']; short: string }> = [
  { id: 'turnout', short: 'Belok' },
  { id: 'scissor_upper', short: 'Inggris A' },
  { id: 'scissor_lower', short: 'Inggris B' },
  { id: 'depot_lead', short: 'Depo' },
  { id: 'freight_lead', short: 'Kargo' },
  { id: 'balai_yasa_lead', short: 'BY' },
];

export function EmplasemenLayoutEditor({ stationId }: { stationId: string }) {
  const [subTab, setSubTab] = useState<EmplasemenSubTab>('general');
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const game = useGameStore((s) => s.game);
  const ed = useGameStore((s) => s.trackEditor);
  const mapOverrideRev = ed.mapOverrideRev;
  const highlightRuleId = ed.highlightRuleId;
  const activeDeck = ed.activeEmplasemenDeck;
  const selectedItem = ed.selectedEmplasemenItem;

  const setHighlightRuleId = useGameStore((s) => s.setHighlightRuleId);
  const setActiveEmplasemenDeck = useGameStore((s) => s.setActiveEmplasemenDeck);
  const setEmplasemenCanvasMode = useGameStore((s) => s.setEmplasemenCanvasMode);
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const updateStationOverride = useGameStore((s) => s.updateStationOverride);
  const resetStationToDefault = useGameStore((s) => s.resetStationToDefault);
  const deleteCustomStation = useGameStore((s) => s.deleteCustomStation);
  const updateStationEmplasemenOverride = useGameStore((s) => s.updateStationEmplasemenOverride);
  const syncDepotLayoutAndLeadTrack = useGameStore((s) => s.syncDepotLayoutAndLeadTrack);
  const transferDepotToStation = useGameStore((s) => s.transferDepotToStation);
  const detachDepotToStandaloneAction = useGameStore((s) => s.detachDepotToStandaloneAction);
  const startDepotLeadTrackFrom = useGameStore((s) => s.startDepotLeadTrackFrom);
  const setTrackEditorTool = useGameStore((s) => s.setTrackEditorTool);
  const selectEditorSegment = useGameStore((s) => s.selectEditorSegment);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);

  const station = game?.stations[stationId];

  const incidentSegments = useMemo(() => {
    if (!game || !station) return [];
    return Object.values(game.segments).filter(
      (seg) => seg.fromId === station.id || seg.toId === station.id
    );
  }, [game, station, mapOverrideRev]);

  const adjacentStations = useMemo(() => {
    if (!game || !station) return [];
    const seen = new Set<string>();
    const out: Array<{ id: string; code: string; name: string }> = [];
    for (const seg of incidentSegments) {
      const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
      if (seen.has(otherId)) continue;
      const other = game.stations[otherId];
      if (other) {
        seen.add(otherId);
        out.push({ id: other.id, code: other.code, name: other.name });
      }
    }
    return out;
  }, [game, station, incidentSegments]);

  const resolvedLayout = useMemo(() => {
    if (!game || !station) return null;
    const dbl = isDoubleTrackStation(game, station.id);
    const pCount = getStationPlatformCount(station);
    const freightLevel = (getStationFreightTerminal(game, station.id)?.level ?? 0) as 0 | 1 | 2 | 3;
    return resolveStationLayoutConfig(station, dbl, pCount, freightLevel);
  }, [game, station, mapOverrideRev]);

  if (!game || !station || !resolvedLayout) return null;

  const overrides = getActiveMapOverrides();
  const layoutOvr: CustomStationEmplasemenOverride = overrides.stationLayouts[station.id] ?? {};
  const isCustomStation = Boolean(overrides.newStations[station.id]);
  const hasUpperDeck = Boolean(resolvedLayout.upperDeck);
  const effectiveDeck: 'ground' | 'upper' = hasUpperDeck && activeDeck === 'upper' ? 'upper' : 'ground';

  // Ground vs Upper deck tracks/platforms/wesels/signals
  const groundTracks: CustomEmplasemenTrackSpec[] =
    layoutOvr.tracks ?? resolvedLayout.tracks.map((t) => ({ ...t }));
  const groundPlatforms: CustomEmplasemenPlatformSpec[] =
    layoutOvr.platforms ??
    resolvedLayout.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] }));
  const groundWesels: CustomEmplasemenWeselSpec[] =
    layoutOvr.wesels ?? resolvedLayout.wesels.map((w) => ({ ...w }));
  const groundSignals: CustomEmplasemenSignalSpec[] = layoutOvr.signals ?? [];

  const upperTracks: CustomEmplasemenTrackSpec[] = resolvedLayout.upperDeck
    ? (layoutOvr.upperDeck?.tracks ?? resolvedLayout.upperDeck.tracks.map((t) => ({ ...t })))
    : [];
  const upperPlatforms: CustomEmplasemenPlatformSpec[] = resolvedLayout.upperDeck
    ? (layoutOvr.upperDeck?.platforms ??
      resolvedLayout.upperDeck.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] })))
    : [];
  const upperWesels: CustomEmplasemenWeselSpec[] = resolvedLayout.upperDeck
    ? (layoutOvr.upperDeck?.wesels ?? resolvedLayout.upperDeck.wesels.map((w) => ({ ...w })))
    : [];
  const upperSignals: CustomEmplasemenSignalSpec[] = layoutOvr.upperDeck?.signals ?? [];

  const activeTracks = effectiveDeck === 'upper' ? upperTracks : groundTracks;
  const activePlatforms = effectiveDeck === 'upper' ? upperPlatforms : groundPlatforms;
  const activeWesels = effectiveDeck === 'upper' ? upperWesels : groundWesels;
  const activeSignals = effectiveDeck === 'upper' ? upperSignals : groundSignals;
  const activeRules: StationTrackRoutingRule[] = layoutOvr.trackRoutingRules ?? [];

  const groundPassengerTrackNos = groundTracks
    .filter((t) => (t.role === 'mainline' || t.role === 'passing_loop') && t.trackNo !== undefined)
    .map((t) => t.trackNo!)
    .sort((a, b) => a - b);
  const upperPassengerTrackNos = upperTracks
    .filter((t) => (t.role === 'mainline' || t.role === 'passing_loop') && t.trackNo !== undefined)
    .map((t) => t.trackNo!)
    .sort((a, b) => a - b);
  const allPassengerTrackNos = Array.from(
    new Set([...groundPassengerTrackNos, ...upperPassengerTrackNos])
  ).sort((a, b) => a - b);
  const activeDeckPassengerTrackNos =
    effectiveDeck === 'upper' ? upperPassengerTrackNos : groundPassengerTrackNos;

  // Snapshot resolved layout into override before mutating
  const mutateLayout = (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved = false
  ) => {
    updateStationEmplasemenOverride(station.id, (prev) => {
      const next: CustomStationEmplasemenOverride = { ...prev };
      if (seedFromResolved) {
        if (!next.tracks) next.tracks = resolvedLayout.tracks.map((t) => ({ ...t }));
        if (!next.platforms) {
          next.platforms = resolvedLayout.platforms.map((p) => ({
            ...p,
            servesTracks: [...p.servesTracks],
          }));
        }
        if (!next.wesels) next.wesels = resolvedLayout.wesels.map((w) => ({ ...w }));
      }
      return fn(next);
    });
  };

  // Mutates either ground deck OR upper deck transparently based on `effectiveDeck`!
  const mutateActiveDeck = (
    mutator: (bucket: {
      tracks: CustomEmplasemenTrackSpec[];
      platforms: CustomEmplasemenPlatformSpec[];
      wesels: CustomEmplasemenWeselSpec[];
      signals: CustomEmplasemenSignalSpec[];
    }) => void
  ) => {
    updateStationEmplasemenOverride(station.id, (prev) => {
      const next: CustomStationEmplasemenOverride = { ...prev };
      if (effectiveDeck === 'upper' && resolvedLayout.upperDeck) {
        const u = { ...(next.upperDeck ?? {}) };
        const bucket = {
          tracks: (u.tracks ?? resolvedLayout.upperDeck.tracks).map((t) => ({ ...t })),
          platforms: (u.platforms ?? resolvedLayout.upperDeck.platforms).map((p) => ({
            ...p,
            servesTracks: [...p.servesTracks],
          })),
          wesels: (u.wesels ?? resolvedLayout.upperDeck.wesels).map((w) => ({ ...w })),
          signals: (u.signals ?? []).map((s) => ({ ...s })),
        };
        mutator(bucket);
        next.upperDeck = { ...u, ...bucket };
      } else {
        const bucket = {
          tracks: (next.tracks ?? resolvedLayout.tracks).map((t) => ({ ...t })),
          platforms: (next.platforms ?? resolvedLayout.platforms).map((p) => ({
            ...p,
            servesTracks: [...p.servesTracks],
          })),
          wesels: (next.wesels ?? resolvedLayout.wesels).map((w) => ({ ...w })),
          signals: (next.signals ?? []).map((s) => ({ ...s })),
        };
        mutator(bucket);
        next.tracks = bucket.tracks;
        next.platforms = bucket.platforms;
        next.wesels = bucket.wesels;
        next.signals = bucket.signals;
      }
      return next;
    });
  };

  // Current effective Layer 2 stationPolicy
  const effectivePolicy: StationAccessPolicy = station.stationPolicy ?? {
    allowedPassThrough: [...ALL_TRAIN_SERVICE_CATEGORIES],
    allowedStopping:
      station.isJunctionNode || station.isDepotOnly
        ? []
        : station.krlOnly
          ? ['commuter']
          : [...ALL_TRAIN_SERVICE_CATEGORIES],
  };

  const setStationPolicy = (nextPol: StationAccessPolicy | null) => {
    updateStationOverride(station.id, { stationPolicy: nextPol }, true);
  };

  const toggleStationService = (
    field: 'allowedPassThrough' | 'allowedStopping',
    cat: TrainServiceCategory
  ) => {
    const passSet = new Set(effectivePolicy.allowedPassThrough);
    const stopSet = new Set(effectivePolicy.allowedStopping);
    if (field === 'allowedPassThrough') {
      if (passSet.has(cat)) {
        passSet.delete(cat);
        stopSet.delete(cat);
      } else {
        passSet.add(cat);
      }
    } else {
      if (stopSet.has(cat)) {
        stopSet.delete(cat);
      } else {
        passSet.add(cat);
        stopSet.add(cat);
      }
    }
    setStationPolicy({
      allowedPassThrough: ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => passSet.has(c)),
      allowedStopping: ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => stopSet.has(c)),
    });
  };

  const currentDepot: CustomIntegratedDepotSpec | null =
    layoutOvr.integratedDepot !== undefined
      ? layoutOvr.integratedDepot
      : resolvedLayout.integratedDepot
        ? {
            ...resolvedLayout.integratedDepot,
            sidingLabels: [...resolvedLayout.integratedDepot.sidingLabels],
          }
        : null;

  const depotMainlineIsDouble = resolvedLayout.mainlineCount >= 2;
  const depotSidingCount = currentDepot?.sidingLabels.length ?? 4;
  const isManggaraiRampActive = Boolean(resolvedLayout.upperDeck?.gambirGroundRamp);

  const addNewRoutingRule = () => {
    const newId = `RULE_${Date.now() % 100000}`;
    const defaultTrack = allPassengerTrackNos[0] ?? 1;
    const rule: StationTrackRoutingRule = {
      id: newId,
      label: `Aturan Jalur #${activeRules.length + 1}`,
      serviceType: 'all',
      stopMode: 'any',
      preferredTracks: [defaultTrack],
      forbiddenTracks: [],
    };
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: [...(draft.trackRoutingRules ?? []), rule],
    }));
    setHighlightRuleId(newId);
  };

  const updateRule = (ruleId: string, patch: Partial<StationTrackRoutingRule>) => {
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: (draft.trackRoutingRules ?? []).map((r) =>
        r.id === ruleId ? { ...r, ...patch } : r
      ),
    }));
  };

  const moveRule = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeRules.length) return;
    mutateLayout((draft) => {
      const list = [...(draft.trackRoutingRules ?? [])];
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return { ...draft, trackRoutingRules: list };
    });
  };

  const deleteRule = (ruleId: string) => {
    if (highlightRuleId === ruleId) setHighlightRuleId(null);
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: (draft.trackRoutingRules ?? []).filter((r) => r.id !== ruleId),
    }));
  };

  const sortedTracks = [...activeTracks].sort((a, b) => a.slotIndex - b.slotIndex);
  const trackLabelForSlot = (slot: number): string => {
    const hit = sortedTracks.find((t) => Math.abs(t.slotIndex - slot) < 0.08);
    return hit ? hit.label : `Slot ${slot.toFixed(1)}`;
  };

  const renderTrackPillGroup = (
    selectedList: number[],
    tone: 'pref' | 'forb',
    onToggle: (tn: number) => void
  ) => {
    const renderRow = (nums: number[], prefix?: string) => (
      <div className="te-pill-wrap" style={{ marginTop: prefix ? 2 : 0 }}>
        {prefix && <span className="te-deck-pill">{prefix}</span>}
        {nums.map((tn) => {
          const active = selectedList.includes(tn);
          return (
            <button
              key={tn}
              type="button"
              className={`te-track-pill ${active ? (tone === 'pref' ? 'is-pref' : 'is-forb') : ''}`}
              onClick={() => onToggle(tn)}
            >
              J{tn}
            </button>
          );
        })}
      </div>
    );
    if (hasUpperDeck && upperPassengerTrackNos.length > 0) {
      return (
        <>
          {renderRow(groundPassengerTrackNos, 'Lt.1')}
          {renderRow(upperPassengerTrackNos, 'Lt.2')}
        </>
      );
    }
    return renderRow(allPassengerTrackNos);
  };

  // Contextual Inspector for item selected directly on the canvas (Wesel / Ramp / Track / Platform / Signal)
  const renderSelectedCanvasItemCard = () => {
    if (!selectedItem) return null;

    if (selectedItem.kind === 'ramp') {
      return (
        <div className="te-card te-selected-card">
          <div className="te-card-head">
            <span className="te-card-title">Terpilih: Ramp Turun GMR→LT.1</span>
            <button
              type="button"
              className="te-mini-btn"
              onClick={() => setSelectedEmplasemenItem(null)}
            >
              Tutup
            </button>
          </div>
          <div className="te-card-body">
            <div className="te-hint">
              Ramp layang Cikini/Gambir menuju Jalur I–II Lt. 1. Klik tombol di bawah atau klik
              kanan langsung di kanvas untuk menghapusnya.
            </div>
            <button
              type="button"
              className="te-btn-danger"
              onClick={() => {
                mutateLayout((draft) => ({
                  ...draft,
                  upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
                }));
                setSelectedEmplasemenItem(null);
              }}
            >
              <Trash2 size={12} /> Hapus Ramp GMR→LT.1
            </button>
          </div>
        </div>
      );
    }

    if (selectedItem.deck !== effectiveDeck) return null;

    if (selectedItem.kind === 'wesel') {
      const w = activeWesels[selectedItem.index];
      if (!w) return null;
      return (
        <div className="te-card te-selected-card">
          <div className="te-card-head">
            <span className="te-card-title">
              Wesel {w.id} · {trackLabelForSlot(w.fromSlot)} → {trackLabelForSlot(w.toSlot)}
            </span>
            <button
              type="button"
              className="te-tiny-btn danger"
              title="Hapus Wesel"
              onClick={() => {
                mutateActiveDeck((b) => {
                  b.wesels.splice(selectedItem.index, 1);
                });
                setSelectedEmplasemenItem(null);
              }}
            >
              <Trash2 size={11} />
            </button>
          </div>
          <div className="te-card-body">
            <div className="te-hint">
              Seret titik <b>oranye (A)</b> atau <b>cyan (B)</b> langsung di kanvas untuk memindah
              &amp; snap ke ujung/grid jalur mana saja.
            </div>
            <div className="te-preset-row">
              {WESEL_KIND_META.map((km) => (
                <button
                  key={km.id}
                  type="button"
                  className={`te-chip ${w.kind === km.id ? 'active' : ''}`}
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
            <div className="te-action-row">
              <button
                type="button"
                className="te-btn-ghost"
                onClick={() =>
                  mutateActiveDeck((b) => {
                    const cur = b.wesels[selectedItem.index];
                    if (!cur) return;
                    const tmpSlot = cur.fromSlot;
                    cur.fromSlot = cur.toSlot;
                    cur.toSlot = tmpSlot;
                    const tmpAlong = cur.fromAlongRatio;
                    cur.fromAlongRatio = cur.toAlongRatio;
                    cur.toAlongRatio = tmpAlong;
                  })
                }
              >
                <ArrowRightLeft size={11} /> Tukar A ↔ B
              </button>
              <button
                type="button"
                className="te-btn-ghost"
                onClick={() =>
                  mutateActiveDeck((b) => {
                    const cur = b.wesels[selectedItem.index];
                    if (!cur) return;
                    cur.end = cur.end === 'left' ? 'right' : 'left';
                    if (cur.fromAlongRatio !== undefined) cur.fromAlongRatio = -cur.fromAlongRatio;
                    if (cur.toAlongRatio !== undefined) cur.toAlongRatio = -cur.toAlongRatio;
                  })
                }
              >
                Balik Kiri/Kanan
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'track') {
      const trk = activeTracks[selectedItem.index];
      if (!trk) return null;
      return (
        <div className="te-card te-selected-card">
          <div className="te-card-head">
            <span className="te-card-title">Jalur Terpilih: {trk.label}</span>
            <button
              type="button"
              className="te-tiny-btn danger"
              disabled={activeTracks.length <= 1}
              title="Hapus Jalur"
              onClick={() => {
                mutateActiveDeck((b) => {
                  if (b.tracks.length <= 1) return;
                  const rem = b.tracks[selectedItem.index];
                  b.tracks.splice(selectedItem.index, 1);
                  if (rem) {
                    b.wesels = b.wesels.filter(
                      (w) =>
                        Math.abs(w.fromSlot - rem.slotIndex) > 0.04 &&
                        Math.abs(w.toSlot - rem.slotIndex) > 0.04
                    );
                  }
                });
                setSelectedEmplasemenItem(null);
              }}
            >
              <Trash2 size={11} />
            </button>
          </div>
          <div className="te-card-body">
            <div className="te-item-top">
              <input
                type="text"
                className="te-short-input"
                value={trk.label}
                onChange={(e) =>
                  mutateActiveDeck((b) => {
                    if (b.tracks[selectedItem.index]) {
                      b.tracks[selectedItem.index].label = e.target.value;
                    }
                  })
                }
              />
              <div className="te-stepper" style={{ flex: 1 }}>
                <button
                  type="button"
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      const t = b.tracks[selectedItem.index];
                      if (!t) return;
                      const oldS = t.slotIndex;
                      const nextS = Number((oldS - 0.5).toFixed(2));
                      t.slotIndex = nextS;
                      for (const w of b.wesels) {
                        if (Math.abs(w.fromSlot - oldS) < 0.04) w.fromSlot = nextS;
                        if (Math.abs(w.toSlot - oldS) < 0.04) w.toSlot = nextS;
                      }
                    })
                  }
                >
                  −
                </button>
                <span>Slot {trk.slotIndex.toFixed(2)}</span>
                <button
                  type="button"
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      const t = b.tracks[selectedItem.index];
                      if (!t) return;
                      const oldS = t.slotIndex;
                      const nextS = Number((oldS + 0.5).toFixed(2));
                      t.slotIndex = nextS;
                      for (const w of b.wesels) {
                        if (Math.abs(w.fromSlot - oldS) < 0.04) w.fromSlot = nextS;
                        if (Math.abs(w.toSlot - oldS) < 0.04) w.toSlot = nextS;
                      }
                    })
                  }
                >
                  +
                </button>
              </div>
            </div>

            <div className="te-preset-row">
              {TRACK_ROLE_META.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  className={`te-chip ${trk.role === rm.id ? 'active' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      if (b.tracks[selectedItem.index]) b.tracks[selectedItem.index].role = rm.id;
                    })
                  }
                >
                  {rm.short}
                </button>
              ))}
            </div>

            <div className="te-seg-control">
              {(
                [
                  ['left', 'Ujung Kiri'],
                  ['both', 'Kiri & Kanan'],
                  ['right', 'Ujung Kanan'],
                ] as const
              ).map(([endVal, lbl]) => (
                <button
                  key={endVal}
                  type="button"
                  className={trk.connectsAt === endVal ? 'active' : ''}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      if (b.tracks[selectedItem.index]) {
                        b.tracks[selectedItem.index].connectsAt = endVal;
                      }
                    })
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="te-pill-wrap">
              <span className="te-mini-label">Boleh KA:</span>
              {SERVICE_META.map((svc) => {
                const curAllowed = trk.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
                const active = curAllowed.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    className={`te-track-pill ${active ? 'is-pref' : ''}`}
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const t = b.tracks[selectedItem.index];
                        if (!t) return;
                        const base = t.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
                        t.allowedServices = active
                          ? base.filter((x) => x !== svc.id)
                          : [...base, svc.id];
                      })
                    }
                  >
                    {svc.short}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'platform') {
      const plat = activePlatforms[selectedItem.index];
      if (!plat) return null;
      return (
        <div className="te-card te-selected-card">
          <div className="te-card-head">
            <span className="te-card-title">Peron #{selectedItem.index + 1} Terpilih</span>
            <button
              type="button"
              className="te-tiny-btn danger"
              onClick={() => {
                mutateActiveDeck((b) => {
                  b.platforms.splice(selectedItem.index, 1);
                });
                setSelectedEmplasemenItem(null);
              }}
            >
              <Trash2 size={11} />
            </button>
          </div>
          <div className="te-card-body">
            <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button
                type="button"
                className={plat.kind === 'island' ? 'active' : ''}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    if (b.platforms[selectedItem.index]) {
                      b.platforms[selectedItem.index].kind = 'island';
                    }
                  })
                }
              >
                Pulau (Island)
              </button>
              <button
                type="button"
                className={plat.kind === 'side' ? 'active' : ''}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    if (b.platforms[selectedItem.index]) {
                      b.platforms[selectedItem.index].kind = 'side';
                    }
                  })
                }
              >
                Sisi (Side)
              </button>
            </div>
            <div className="te-field-grid">
              <div className="te-field">
                <span>Lebar ({Math.round(plat.widthFactor * 100)}%)</span>
                <div className="te-stepper">
                  <button
                    type="button"
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const p = b.platforms[selectedItem.index];
                        if (p) p.widthFactor = Number(Math.max(0.25, p.widthFactor - 0.08).toFixed(2));
                      })
                    }
                  >
                    −
                  </button>
                  <span>{Math.round(plat.widthFactor * 100)}%</span>
                  <button
                    type="button"
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const p = b.platforms[selectedItem.index];
                        if (p) p.widthFactor = Number(Math.min(1.4, p.widthFactor + 0.08).toFixed(2));
                      })
                    }
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="te-field">
                <span>Panjang ({Math.round((plat.lengthFactor ?? 0.9) * 100)}%)</span>
                <div className="te-stepper">
                  <button
                    type="button"
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const p = b.platforms[selectedItem.index];
                        if (p) {
                          p.lengthFactor = Number(
                            Math.max(0.35, (p.lengthFactor ?? 0.9) - 0.1).toFixed(2)
                          );
                        }
                      })
                    }
                  >
                    −
                  </button>
                  <span>{Math.round((plat.lengthFactor ?? 0.9) * 100)}%</span>
                  <button
                    type="button"
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const p = b.platforms[selectedItem.index];
                        if (p) {
                          p.lengthFactor = Number(
                            Math.min(1.25, (p.lengthFactor ?? 0.9) + 0.1).toFixed(2)
                          );
                        }
                      })
                    }
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            <div className="te-pill-wrap">
              <span className="te-mini-label">Melayani:</span>
              {activeDeckPassengerTrackNos.map((tn) => {
                const active = plat.servesTracks.includes(tn);
                return (
                  <button
                    key={tn}
                    type="button"
                    className={`te-track-pill ${active ? 'is-pref' : ''}`}
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const p = b.platforms[selectedItem.index];
                        if (!p) return;
                        p.servesTracks = active
                          ? p.servesTracks.filter((x) => x !== tn)
                          : [...p.servesTracks, tn].sort((a, c) => a - c);
                      })
                    }
                  >
                    J{tn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'signal') {
      const sig = activeSignals[selectedItem.index];
      if (!sig) return null;
      return (
        <div className="te-card te-selected-card">
          <div className="te-card-head">
            <span className="te-card-title">Sinyal {sig.label}</span>
            <button
              type="button"
              className="te-tiny-btn danger"
              onClick={() => {
                mutateActiveDeck((b) => {
                  b.signals.splice(selectedItem.index, 1);
                });
                setSelectedEmplasemenItem(null);
              }}
            >
              <Trash2 size={11} />
            </button>
          </div>
          <div className="te-card-body">
            <div className="te-item-top">
              <input
                type="text"
                className="te-short-input"
                value={sig.label}
                onChange={(e) =>
                  mutateActiveDeck((b) => {
                    if (b.signals[selectedItem.index]) {
                      b.signals[selectedItem.index].label = e.target.value;
                    }
                  })
                }
              />
              <div className="te-preset-row">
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
                    className={`te-chip ${sig.kind === k ? 'active' : ''}`}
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
            </div>
            <div className="te-hint">Seret langsung lampu sinyal di kanvas untuk memindah posisi.</div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="te-section-stack">
      {/* Header badge */}
      <div className="te-entity-header">
        <div>
          <div className="te-entity-title">
            {station.name} <span className="te-badge-code">{station.code}</span>
            {station.isJunctionNode && <span className="te-badge-warn">WESEL</span>}
            {station.isDepotOnly && <span className="te-badge-code">DEPO MANDIRI</span>}
          </div>
          <div className="te-entity-sub mono">
            {hasUpperDeck
              ? `${allPassengerTrackNos.length} Jalur (Lt.1: ${groundPassengerTrackNos.length} · Lt.2: ${upperPassengerTrackNos.length})`
              : `${allPassengerTrackNos.length} Jalur`}{' '}
            · {incidentSegments.length} segmen terhubung
          </div>
        </div>
        <button
          type="button"
          className="te-icon-btn"
          title="Fokus & Zoom ke Emplasemen"
          onClick={() => focusMapLocation(station.lat, station.lng, 18)}
        >
          <Crosshair size={13} />
        </button>
      </div>

      {/* Full-Screen Meja VDU Station Editor Launcher */}
      <div className="te-card is-accent">
        <div className="te-card-head">
          <span className="te-card-title">
            <Maximize2 size={13} /> Meja VDU Editor (Layar Penuh)
          </span>
        </div>
        <div className="te-card-body">
          <div className="te-hint">
            Edit jalur, peron, wesel (pick &amp; snap), sinyal, Depo, dan Policy stasiun secara
            leluasa di layar penuh bergaya VDU PPKA.
          </div>
          <button
            type="button"
            className="te-btn-primary"
            onClick={() => openStationVdu(station.id, 'none')}
          >
            <Maximize2 size={13} /> Buka Layar Penuh VDU ({station.code})
          </button>
          <div className="te-preset-row">
            <button
              type="button"
              className="te-chip"
              onClick={() => {
                setEmplasemenCanvasMode('select');
                openStationVdu(station.id, 'none');
              }}
            >
              Jalur &amp; Peron
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() => {
                setEmplasemenCanvasMode('place_wesel');
                openStationVdu(station.id, 'none');
              }}
            >
              + Wesel Snap
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() => {
                setEmplasemenCanvasMode('place_signal');
                openStationVdu(station.id, 'none');
              }}
            >
              + Sinyal
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() => openStationVdu(station.id, 'depo')}
            >
              Depo
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() => openStationVdu(station.id, 'policy')}
            >
              Policy ({activeRules.length})
            </button>
          </div>
        </div>
      </div>

      {/* Contextual Selected Canvas Item Card (always accessible right at top!) */}
      {renderSelectedCanvasItemCard()}

      {/* Sub-tabs */}
      <div className="te-subtabs">
        <button
          type="button"
          className={subTab === 'general' ? 'active' : ''}
          onClick={() => setSubTab('general')}
        >
          Umum &amp; Depo
        </button>
        <button
          type="button"
          className={subTab === 'policy' ? 'active' : ''}
          onClick={() => setSubTab('policy')}
        >
          Policy ({allPassengerTrackNos.length}J)
        </button>
        <button
          type="button"
          className={subTab === 'tracks_platforms' ? 'active' : ''}
          onClick={() => setSubTab('tracks_platforms')}
        >
          Jalur &amp; Peron
        </button>
        <button
          type="button"
          className={subTab === 'wesel_signals' ? 'active' : ''}
          onClick={() => setSubTab('wesel_signals')}
        >
          Wesel ({activeWesels.length})
        </button>
      </div>

      {/* TAB 1: UMUM & DEPO */}
      {subTab === 'general' && (
        <div className="te-tab-body">
          {/* Multi-Level Deck & Ramp Controls (Manggarai, Kampung Bandan) */}
          {hasUpperDeck && resolvedLayout.upperDeck && (
            <div className="te-card is-accent">
              <div className="te-card-head">
                <span className="te-card-title">
                  <Layers size={13} /> Stasiun Bertingkat (Lt. 1 &amp; Lt. 2 Layang)
                </span>
              </div>
              <div className="te-card-body">
                <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    className={effectiveDeck === 'ground' ? 'active' : ''}
                    onClick={() => setActiveEmplasemenDeck('ground')}
                  >
                    Lt. 1 Dasar (J1–J{groundPassengerTrackNos.length})
                  </button>
                  <button
                    type="button"
                    className={effectiveDeck === 'upper' ? 'active' : ''}
                    onClick={() => setActiveEmplasemenDeck('upper')}
                  >
                    Lt. 2 Layang (J{upperPassengerTrackNos[0] ?? 7}–J
                    {upperPassengerTrackNos[upperPassengerTrackNos.length - 1] ?? 10})
                  </button>
                </div>

                {/* Manggarai descending ramp toggle / delete */}
                {resolvedLayout.variant === 'manggarai_multilevel' && (
                  <div className="te-compact-row">
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#f8fafc' }}>
                        Ramp Turun WESEL GMR→LT.1
                      </div>
                      <div className="te-mini-heading">
                        {isManggaraiRampActive
                          ? 'Aktif (tersambung ke Jalur I–II & SEG_CKI_MRI)'
                          : 'Dihapus / Nonaktif'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={isManggaraiRampActive ? 'te-btn-danger' : 'te-btn-primary'}
                      style={{ flex: 'none', padding: '4px 8px', fontSize: 10 }}
                      onClick={() =>
                        mutateLayout((draft) => ({
                          ...draft,
                          upperDeck: {
                            ...(draft.upperDeck ?? {}),
                            gambirGroundRamp: !isManggaraiRampActive,
                          },
                        }))
                      }
                    >
                      {isManggaraiRampActive ? 'Hapus Ramp' : 'Aktifkan'}
                    </button>
                  </div>
                )}

                {/* Per-segment deck assignment chips (Lt.1 vs Lt.2) */}
                {incidentSegments.length > 0 && (
                  <div className="te-throat-list">
                    <div className="te-mini-heading">Lantai Koneksi Segmen Terhubung</div>
                    {incidentSegments.map((seg) => {
                      const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
                      const otherCode = game.stations[otherId]?.code ?? otherId;
                      const upperSegIds = resolvedLayout.upperDeck?.segmentIds ?? [];
                      const isOnUpper = upperSegIds.includes(seg.id);
                      return (
                        <div key={seg.id} className="te-compact-row">
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#e2e8f0' }}>
                            ↔ {otherCode}
                          </span>
                          <div className="te-btn-group">
                            <button
                              type="button"
                              className={`te-chip ${!isOnUpper ? 'active' : ''}`}
                              onClick={() =>
                                mutateLayout((draft) => ({
                                  ...draft,
                                  upperDeck: {
                                    ...(draft.upperDeck ?? {}),
                                    segmentIds: upperSegIds.filter((x) => x !== seg.id),
                                  },
                                }))
                              }
                            >
                              Lt. 1
                            </button>
                            <button
                              type="button"
                              className={`te-chip ${isOnUpper ? 'active' : ''}`}
                              onClick={() =>
                                mutateLayout((draft) => ({
                                  ...draft,
                                  upperDeck: {
                                    ...(draft.upperDeck ?? {}),
                                    segmentIds: Array.from(new Set([...upperSegIds, seg.id])),
                                  },
                                }))
                              }
                            >
                              Lt. 2
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Depo Configuration — Friendly Visual Controls + Auto-Sync */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                <Warehouse size={13} />{' '}
                {station.isDepotOnly ? 'Konfigurasi Depo Mandiri' : 'Fasilitas Depo Stabling'}
              </span>
              <label className="te-switch">
                <input
                  type="checkbox"
                  checked={Boolean(station.hasDepot)}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    syncDepotLayoutAndLeadTrack(station.id, {
                      disableDepot: !enabled,
                    });
                  }}
                />
                <span>{station.hasDepot ? 'Aktif' : 'Nonaktif'}</span>
              </label>
            </div>
            {station.hasDepot && (
              <div className="te-card-body">
                {/* Standalone Depo Mainline Count (Single vs Double Track) + Bidirectional Lead Sync! */}
                {station.isDepotOnly && (
                  <div className="te-field">
                    <span>Jalur Utama / Akses Depo (Sinkron 2 Arah dgn Jalur Penghubung)</span>
                    <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button
                        type="button"
                        className={!depotMainlineIsDouble ? 'active' : ''}
                        onClick={() =>
                          syncDepotLayoutAndLeadTrack(station.id, {
                            depotMainlineMode: 'single',
                            syncConnectedSegments: true,
                          })
                        }
                      >
                        1 Single Track (L1)
                      </button>
                      <button
                        type="button"
                        className={depotMainlineIsDouble ? 'active' : ''}
                        onClick={() =>
                          syncDepotLayoutAndLeadTrack(station.id, {
                            depotMainlineMode: 'double',
                            syncConnectedSegments: true,
                          })
                        }
                      >
                        2 Double Track (L1–L2)
                      </button>
                    </div>
                    <div className="te-hint">
                      Mengubah Single ↔ Double otomatis menyamakan segmen akses terhubung + memasang
                      wesel crossover <b>L1↔L2</b> &amp; tangga wesel <b>D1–D{depotSidingCount}</b>.
                    </div>
                  </div>
                )}

                {/* Depo Siding Count Stepper (auto-syncs tracks & ladder wesels!) */}
                <div className="te-field">
                  <span>Jumlah Jalur Depo (otomatis + wesel penghubungnya)</span>
                  <div className="te-stepper">
                    <button
                      type="button"
                      disabled={depotSidingCount <= 1}
                      onClick={() => {
                        const nextCnt = Math.max(1, depotSidingCount - 1);
                        syncDepotLayoutAndLeadTrack(station.id, {
                          depotPatch: {
                            sidingLabels: Array.from({ length: nextCnt }, (_, i) => `D${i + 1}`),
                          },
                        });
                      }}
                    >
                      −
                    </button>
                    <span>
                      {depotSidingCount} Jalur (D1–D{depotSidingCount})
                    </span>
                    <button
                      type="button"
                      disabled={depotSidingCount >= 8}
                      onClick={() => {
                        const nextCnt = Math.min(8, depotSidingCount + 1);
                        syncDepotLayoutAndLeadTrack(station.id, {
                          depotPatch: {
                            sidingLabels: Array.from({ length: nextCnt }, (_, i) => `D${i + 1}`),
                          },
                        });
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Tipe Layanan Depo (Chips, zero dropdown) */}
                <div className="te-field">
                  <span>Tipe Layanan Depo</span>
                  <div className="te-seg-control">
                    {(
                      [
                        ['mixed', 'Campuran'],
                        ['krl', 'KRL (LAA)'],
                        ['intercity', 'KAJJ / Loko'],
                      ] as const
                    ).map(([dt, lbl]) => {
                      const curType =
                        station.depotType ??
                        (['DP', 'MRI', 'BKD', 'BOO'].includes(station.id)
                          ? station.id === 'BKD'
                            ? 'krl'
                            : 'mixed'
                          : 'intercity');
                      return (
                        <button
                          key={dt}
                          type="button"
                          className={curType === dt ? 'active' : ''}
                          onClick={() => updateStationOverride(station.id, { depotType: dt }, true)}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sisi & Ujung Sambung (Visual Chips, supports Kiri / Kanan / Tembus!) */}
                <div className="te-field">
                  <span>Sisi Depo</span>
                  <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <button
                      type="button"
                      className={(currentDepot?.side ?? 'bottom') === 'top' ? 'active' : ''}
                      onClick={() =>
                        syncDepotLayoutAndLeadTrack(station.id, { depotPatch: { side: 'top' } })
                      }
                    >
                      Atas / Utara
                    </button>
                    <button
                      type="button"
                      className={(currentDepot?.side ?? 'bottom') === 'bottom' ? 'active' : ''}
                      onClick={() =>
                        syncDepotLayoutAndLeadTrack(station.id, { depotPatch: { side: 'bottom' } })
                      }
                    >
                      Bawah / Selatan
                    </button>
                  </div>
                </div>

                <div className="te-field">
                  <span>Ujung Sambung Tangga Wesel Depo</span>
                  <div className="te-seg-control">
                    {(
                      [
                        ['left', 'Kiri'],
                        ['both', 'Tembus (2 Ujung)'],
                        ['right', 'Kanan'],
                      ] as const
                    ).map(([ce, lbl]) => (
                      <button
                        key={ce}
                        type="button"
                        className={(currentDepot?.connectEnd ?? 'right') === ce ? 'active' : ''}
                        onClick={() =>
                          syncDepotLayoutAndLeadTrack(station.id, {
                            depotPatch: { connectEnd: ce },
                          })
                        }
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="te-check-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={currentDepot?.hasShed ?? true}
                      onChange={(e) =>
                        syncDepotLayoutAndLeadTrack(station.id, {
                          depotPatch: { hasShed: e.target.checked },
                        })
                      }
                    />
                    <span>Bangunan Hanggar / Los Depo</span>
                  </label>
                </div>

                <div className="te-action-row" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="te-btn-primary"
                    onClick={() => startDepotLeadTrackFrom(station.id)}
                  >
                    <Waypoints size={12} /> + Bangun Jalur ke Depo Ini
                  </button>
                </div>

                <div className="te-action-row">
                  {station.isDepotOnly ? (
                    <button
                      type="button"
                      className="te-btn-ghost"
                      onClick={() => setTrackEditorTool('move_station')}
                    >
                      <Move size={12} /> Geser Lokasi Depo
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="te-btn-ghost"
                      onClick={() => detachDepotToStandaloneAction(station.id)}
                    >
                      <Move size={12} /> Pisahkan Jadi Depo Mandiri
                    </button>
                  )}
                </div>

                {/* Transfer Depo */}
                <div className="te-item-card" style={{ marginTop: 4 }}>
                  <div className="te-mini-heading">
                    <ArrowRightLeft size={11} style={{ verticalAlign: '-1px' }} /> Pindahkan Depo &amp;
                    Armada
                  </div>
                  <div className="te-action-row">
                    <select
                      style={{ flex: 1, minWidth: 0 }}
                      value={transferTargetId}
                      onChange={(e) => setTransferTargetId(e.target.value)}
                    >
                      <option value="">-- Pilih Stasiun Tujuan --</option>
                      {Object.values(game.stations)
                        .filter((s) => s.id !== station.id && !s.isJunctionNode && s.unlocked)
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code})
                            {s.hasDepot ? ' [Sudah ada Depo]' : ''}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      className="te-mini-btn"
                      disabled={!transferTargetId}
                      onClick={() => {
                        if (!transferTargetId) return;
                        transferDepotToStation(station.id, transferTargetId);
                        setTransferTargetId('');
                      }}
                    >
                      Pindah
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Identity & Basic Station Settings */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Identitas &amp; Orientasi</span>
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
                    onChange={(e) =>
                      updateStationOverride(station.id, { name: e.target.value }, false)
                    }
                  />
                </label>
                <label className="te-field">
                  <span>Kode</span>
                  <input
                    type="text"
                    maxLength={6}
                    value={station.code}
                    onChange={(e) =>
                      updateStationOverride(
                        station.id,
                        { code: e.target.value.toUpperCase() },
                        false
                      )
                    }
                  />
                </label>
              </div>

              {!station.isDepotOnly && (
                <div className="te-field">
                  <span>Kelas Stasiun</span>
                  <div className="te-seg-control">
                    {(
                      [
                        ['kecil', 'Kecil'],
                        ['menengah', 'Menengah'],
                        ['besar', 'Besar / Hub'],
                      ] as const
                    ).map(([cls, lbl]) => (
                      <button
                        key={cls}
                        type="button"
                        className={station.stationClass === cls ? 'active' : ''}
                        onClick={() =>
                          updateStationOverride(station.id, { stationClass: cls }, true)
                        }
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="te-field">
                <span>
                  Sudut Koridor:{' '}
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
                  <div className="te-mini-heading">
                    Jalur Terhubung ({incidentSegments.length}) — klik untuk edit kurva
                  </div>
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
                            setTrackEditorTool('reshape');
                            selectEditorSegment(seg.id);
                          }}
                        >
                          ↔ {other?.code ?? otherId} ({seg.isDoubleTrack ? '2T' : '1T'}
                          {seg.isElectrified ? ' ⚡' : ''})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="te-action-row">
            <button
              type="button"
              className="te-btn-ghost"
              onClick={() => resetStationToDefault(station.id)}
            >
              <RotateCcw size={12} /> Reset Stasiun
            </button>
            <button
              type="button"
              className="te-btn-danger"
              onClick={() => deleteCustomStation(station.id)}
              title={
                isCustomStation
                  ? 'Hapus stasiun/depo buatan ini'
                  : 'Hapus stasiun & segmen terkait dari peta aktif'
              }
            >
              <Trash2 size={12} /> Hapus
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: POLICY & JALUR KA (LAYER 2 + LAYER 3 — ALL TRACKS J1..J10!) */}
      {subTab === 'policy' && (
        <div className="te-tab-body">
          {/* Layer 2 */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                <Shield size={13} /> Layer 2: Akses &amp; Pemberhentian Stasiun
              </span>
            </div>
            <div className="te-card-body">
              <div className="te-preset-row">
                <button
                  type="button"
                  className="te-chip"
                  onClick={() =>
                    setStationPolicy({
                      allowedPassThrough: ['intercity', 'commuter', 'freight'],
                      allowedStopping: ['intercity', 'commuter', 'freight'],
                    })
                  }
                >
                  Semua KA
                </button>
                <button
                  type="button"
                  className="te-chip"
                  onClick={() =>
                    setStationPolicy({
                      allowedPassThrough: ['intercity', 'commuter', 'freight'],
                      allowedStopping: ['commuter'],
                    })
                  }
                >
                  Stop KRL Saja
                </button>
                <button
                  type="button"
                  className="te-chip"
                  onClick={() =>
                    setStationPolicy({
                      allowedPassThrough: ['intercity', 'freight'],
                      allowedStopping: ['intercity', 'freight'],
                    })
                  }
                >
                  Tanpa KRL
                </button>
                <button
                  type="button"
                  className="te-chip"
                  onClick={() =>
                    setStationPolicy({
                      allowedPassThrough: ['intercity', 'commuter', 'freight'],
                      allowedStopping: [],
                    })
                  }
                >
                  Melintas (LS)
                </button>
                <button
                  type="button"
                  className="te-chip"
                  onClick={() =>
                    setStationPolicy({
                      allowedPassThrough: ['freight'],
                      allowedStopping: ['freight'],
                    })
                  }
                >
                  Khusus Barang
                </button>
              </div>

              <div className="te-policy-matrix">
                <div className="te-policy-head">
                  <span>Jenis KA</span>
                  <span>Melintas</span>
                  <span>Berhenti</span>
                </div>
                {SERVICE_META.map((svc) => {
                  const canPass = effectivePolicy.allowedPassThrough.includes(svc.id);
                  const canStop = effectivePolicy.allowedStopping.includes(svc.id);
                  return (
                    <div key={svc.id} className="te-policy-row">
                      <span>{svc.label}</span>
                      <input
                        type="checkbox"
                        checked={canPass}
                        onChange={() => toggleStationService('allowedPassThrough', svc.id)}
                      />
                      <input
                        type="checkbox"
                        checked={canStop}
                        onChange={() => toggleStationService('allowedStopping', svc.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Layer 3 — Detects BOTH Ground (J1-J6) and Upper Deck (J7-J10) */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                Layer 3: Aturan Jalur ({allPassengerTrackNos.length} Jalur Terdeteksi)
              </span>
              <button type="button" className="te-mini-btn" onClick={addNewRoutingRule}>
                <Plus size={12} /> Rule
              </button>
            </div>
            <div className="te-card-body">
              {activeRules.length === 0 ? (
                <div className="te-empty-hint">
                  Belum ada aturan jalur khusus. Mendukung seluruh jalur (
                  {allPassengerTrackNos.map((n) => `J${n}`).join(', ')}).
                </div>
              ) : (
                <div className="te-rule-list">
                  {activeRules.map((rule, idx) => {
                    const isHi = highlightRuleId === rule.id;
                    return (
                      <div
                        key={rule.id}
                        className={`te-rule-card ${isHi ? 'is-highlighted' : ''}`}
                      >
                        <div className="te-rule-top">
                          <input
                            type="text"
                            className="te-rule-label-input"
                            value={rule.label}
                            onChange={(e) => updateRule(rule.id, { label: e.target.value })}
                          />
                          <div className="te-rule-btns">
                            <button
                              type="button"
                              className={`te-tiny-btn ${isHi ? 'active' : ''}`}
                              title="Sorot jalur hijau/merah di peta"
                              onClick={() => setHighlightRuleId(isHi ? null : rule.id)}
                            >
                              <Eye size={11} />
                            </button>
                            <button
                              type="button"
                              className="te-tiny-btn"
                              disabled={idx === 0}
                              onClick={() => moveRule(idx, -1)}
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              className="te-tiny-btn"
                              disabled={idx === activeRules.length - 1}
                              onClick={() => moveRule(idx, 1)}
                            >
                              <ArrowDown size={11} />
                            </button>
                            <button
                              type="button"
                              className="te-tiny-btn danger"
                              onClick={() => deleteRule(rule.id)}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>

                        {/* Service & StopMode Chips (no dropdowns!) */}
                        <div className="te-preset-row">
                          {(
                            [
                              ['all', 'Semua'],
                              ['intercity', 'KAJJ'],
                              ['commuter', 'KRL'],
                              ['freight', 'BRG'],
                            ] as const
                          ).map(([sv, lbl]) => (
                            <button
                              key={sv}
                              type="button"
                              className={`te-chip ${(rule.serviceType ?? 'all') === sv ? 'active' : ''}`}
                              onClick={() => updateRule(rule.id, { serviceType: sv })}
                            >
                              {lbl}
                            </button>
                          ))}
                          <span style={{ opacity: 0.35 }}>|</span>
                          {(
                            [
                              ['any', 'Semua'],
                              ['stopping', 'Stop'],
                              ['pass_through', 'LS'],
                            ] as const
                          ).map(([sm, lbl]) => (
                            <button
                              key={sm}
                              type="button"
                              className={`te-chip ${(rule.stopMode ?? 'any') === sm ? 'active' : ''}`}
                              onClick={() => updateRule(rule.id, { stopMode: sm })}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>

                        <div className="te-field-grid">
                          <label className="te-field">
                            <span>Dari / Ke Segmen</span>
                            <select
                              value={rule.segmentId ?? ''}
                              onChange={(e) =>
                                updateRule(rule.id, {
                                  segmentId: e.target.value || undefined,
                                })
                              }
                            >
                              <option value="">Semua Segmen</option>
                              {rule.segmentId &&
                                !incidentSegments.some((s) => s.id === rule.segmentId) && (
                                  <option value={rule.segmentId}>
                                    ⚠ Segmen lama ({rule.segmentId})
                                  </option>
                                )}
                              {incidentSegments.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="te-field">
                            <span>Tujuan Berikutnya</span>
                            <select
                              value={rule.nextStationId ?? ''}
                              onChange={(e) =>
                                updateRule(rule.id, {
                                  nextStationId: e.target.value || undefined,
                                })
                              }
                            >
                              <option value="">Semua Tujuan</option>
                              {adjacentStations.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.code} ({st.name})
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="te-track-picker">
                          <span className="te-mini-heading">
                            Jalur Prioritas (Hijau): {rule.preferredTracks.join(' → ') || '-'}
                          </span>
                          {renderTrackPillGroup(rule.preferredTracks, 'pref', (tn) => {
                            const active = rule.preferredTracks.includes(tn);
                            const nextPref = active
                              ? rule.preferredTracks.filter((x) => x !== tn)
                              : [...rule.preferredTracks, tn];
                            const nextForb = (rule.forbiddenTracks ?? []).filter((x) => x !== tn);
                            updateRule(rule.id, {
                              preferredTracks: nextPref,
                              forbiddenTracks: nextForb,
                            });
                          })}
                        </div>

                        <div className="te-track-picker">
                          <span className="te-mini-heading">
                            Jalur Terlarang (Merah): {(rule.forbiddenTracks ?? []).join(', ') || '-'}
                          </span>
                          {renderTrackPillGroup(rule.forbiddenTracks ?? [], 'forb', (tn) => {
                            const curForb = rule.forbiddenTracks ?? [];
                            const active = curForb.includes(tn);
                            const nextForb = active
                              ? curForb.filter((x) => x !== tn)
                              : [...curForb, tn];
                            const nextPref = rule.preferredTracks.filter((x) => x !== tn);
                            updateRule(rule.id, {
                              preferredTracks: nextPref,
                              forbiddenTracks: nextForb,
                            });
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: JALUR & PERON (CANVAS-FIRST + COMPACT CLICKABLE LIST) */}
      {subTab === 'tracks_platforms' && (
        <div className="te-tab-body">
          <div className="te-action-row">
            <button
              type="button"
              className="te-btn-primary"
              onClick={() => setEmplasemenCanvasMode('place_track')}
            >
              <Spline size={12} /> + Tambah Jalur di Kanvas
            </button>
            <button
              type="button"
              className="te-btn-ghost"
              onClick={() => setEmplasemenCanvasMode('place_platform')}
            >
              <LayoutGrid size={12} /> + Peron
            </button>
          </div>

          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                Jalur {effectiveDeck === 'upper' ? 'Lt. 2 Layang' : 'Lt. 1'} ({activeTracks.length})
              </span>
              <span className="te-mini-heading">Klik untuk pilih &amp; seret di kanvas</span>
            </div>
            <div className="te-card-body">
              <div className="te-compact-list">
                {activeTracks.map((trk, idx) => {
                  const isSel =
                    selectedItem?.kind === 'track' &&
                    selectedItem.deck === effectiveDeck &&
                    selectedItem.index === idx;
                  const roleTag =
                    TRACK_ROLE_META.find((r) => r.id === trk.role)?.short ?? trk.role;
                  return (
                    <div
                      key={`${trk.label}_${idx}`}
                      className={`te-compact-row is-clickable ${isSel ? 'is-selected' : ''}`}
                      onClick={() => {
                        setEmplasemenCanvasMode('select');
                        setSelectedEmplasemenItem({
                          kind: 'track',
                          deck: effectiveDeck,
                          index: idx,
                        });
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="te-badge-code">{trk.label}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#e2e8f0' }}>
                          {roleTag}
                        </span>
                        <span className="te-mini-heading mono">slot {trk.slotIndex.toFixed(1)}</span>
                      </div>
                      <button
                        type="button"
                        className="te-tiny-btn danger"
                        disabled={activeTracks.length <= 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          mutateActiveDeck((b) => {
                            if (b.tracks.length <= 1) return;
                            const rem = b.tracks[idx];
                            b.tracks.splice(idx, 1);
                            if (rem) {
                              b.wesels = b.wesels.filter(
                                (w) =>
                                  Math.abs(w.fromSlot - rem.slotIndex) > 0.04 &&
                                  Math.abs(w.toSlot - rem.slotIndex) > 0.04
                              );
                            }
                          });
                          if (isSel) setSelectedEmplasemenItem(null);
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                Peron {effectiveDeck === 'upper' ? 'Lt. 2' : 'Lt. 1'} ({activePlatforms.length})
              </span>
            </div>
            <div className="te-card-body">
              {activePlatforms.length === 0 ? (
                <div className="te-empty-hint">
                  Belum ada peron. Klik <b>+ Peron</b> lalu klik pada grid kanvas untuk memasang.
                </div>
              ) : (
                <div className="te-compact-list">
                  {activePlatforms.map((plat, idx) => {
                    const isSel =
                      selectedItem?.kind === 'platform' &&
                      selectedItem.deck === effectiveDeck &&
                      selectedItem.index === idx;
                    return (
                      <div
                        key={plat.id}
                        className={`te-compact-row is-clickable ${isSel ? 'is-selected' : ''}`}
                        onClick={() => {
                          setEmplasemenCanvasMode('select');
                          setSelectedEmplasemenItem({
                            kind: 'platform',
                            deck: effectiveDeck,
                            index: idx,
                          });
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="te-badge-code">P{idx + 1}</span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#e2e8f0' }}>
                            {plat.kind === 'island' ? 'Pulau' : 'Sisi'}
                          </span>
                          <span className="te-mini-heading">
                            {plat.servesTracks.map((n) => `J${n}`).join(', ') || '–'}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="te-tiny-btn danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            mutateActiveDeck((b) => {
                              b.platforms.splice(idx, 1);
                            });
                            if (isSel) setSelectedEmplasemenItem(null);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WESEL & SINYAL (CANVAS PICK & SNAP — ZERO DROPDOWN WALL!) */}
      {subTab === 'wesel_signals' && (
        <div className="te-tab-body">
          <div className="te-card is-accent">
            <div className="te-card-head">
              <span className="te-card-title">
                <GitBranch size={13} /> Pasang Wesel di Kanvas (Pick &amp; Snap)
              </span>
            </div>
            <div className="te-card-body">
              <div className="te-hint">
                <b>Cara Cepat:</b> Klik tombol di bawah → klik <b>Titik Asal (A)</b> di rel/ujung
                jalur pada peta → arahkan &amp; snap ke <b>Titik Tujuan (B)</b> lalu klik! Klik
                kanan pada wesel mana saja di kanvas untuk menghapus.
              </div>
              <div className="te-action-row">
                <button
                  type="button"
                  className={ed.emplasemenCanvasMode === 'place_wesel' ? 'te-btn-primary' : 'te-btn-ghost'}
                  onClick={() => setEmplasemenCanvasMode('place_wesel')}
                >
                  <GitBranch size={12} />{' '}
                  {ed.emplasemenCanvasMode === 'place_wesel'
                    ? 'Mode Snap Wesel Aktif'
                    : 'Mulai Pick & Snap Wesel'}
                </button>
                <button
                  type="button"
                  className="te-btn-ghost"
                  onClick={() => setEmplasemenCanvasMode('place_signal')}
                >
                  <TrafficCone size={12} /> + Sinyal
                </button>
              </div>
            </div>
          </div>

          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                Daftar Wesel {effectiveDeck === 'upper' ? 'Lt. 2' : 'Lt. 1'} ({activeWesels.length})
              </span>
              <span className="te-mini-heading">Klik untuk seret handle A/B</span>
            </div>
            <div className="te-card-body">
              {activeWesels.length === 0 ? (
                <div className="te-empty-hint">
                  Belum ada wesel di lantai ini. Gunakan <b>Pick &amp; Snap Wesel</b> langsung di
                  kanvas!
                </div>
              ) : (
                <div className="te-compact-list">
                  {activeWesels.map((w, idx) => {
                    const isSel =
                      selectedItem?.kind === 'wesel' &&
                      selectedItem.deck === effectiveDeck &&
                      selectedItem.index === idx;
                    const kindShort =
                      WESEL_KIND_META.find((k) => k.id === w.kind)?.short ?? w.kind;
                    return (
                      <div
                        key={`${w.id}_${idx}`}
                        className={`te-compact-row is-clickable ${isSel ? 'is-selected' : ''}`}
                        onClick={() => {
                          setEmplasemenCanvasMode('select');
                          setSelectedEmplasemenItem({
                            kind: 'wesel',
                            deck: effectiveDeck,
                            index: idx,
                          });
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <span className="te-badge-code">{w.id}</span>
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: '#e2e8f0',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {trackLabelForSlot(w.fromSlot)} → {trackLabelForSlot(w.toSlot)}
                          </span>
                          <span className="te-mini-heading">
                            · {kindShort} · {w.end === 'left' ? 'Kiri' : 'Kanan'}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="te-tiny-btn danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            mutateActiveDeck((b) => {
                              b.wesels.splice(idx, 1);
                            });
                            if (isSel) setSelectedEmplasemenItem(null);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Lampu Sinyal Tambahan ({activeSignals.length})</span>
            </div>
            <div className="te-card-body">
              {activeSignals.length === 0 ? (
                <div className="te-empty-hint">
                  Sinyal standar SK/SM/SL terpasang otomatis. Klik <b>+ Sinyal</b> lalu klik titik
                  rel di kanvas untuk menambah sinyal ekstra.
                </div>
              ) : (
                <div className="te-compact-list">
                  {activeSignals.map((sig, idx) => {
                    const isSel =
                      selectedItem?.kind === 'signal' &&
                      selectedItem.deck === effectiveDeck &&
                      selectedItem.index === idx;
                    return (
                      <div
                        key={sig.id}
                        className={`te-compact-row is-clickable ${isSel ? 'is-selected' : ''}`}
                        onClick={() => {
                          setEmplasemenCanvasMode('select');
                          setSelectedEmplasemenItem({
                            kind: 'signal',
                            deck: effectiveDeck,
                            index: idx,
                          });
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="te-badge-code">{sig.label}</span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#e2e8f0' }}>
                            {sig.kind.toUpperCase()}
                          </span>
                          <span className="te-mini-heading">
                            slot {sig.acrossSlot.toFixed(1)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="te-tiny-btn danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            mutateActiveDeck((b) => {
                              b.signals.splice(idx, 1);
                            });
                            if (isSel) setSelectedEmplasemenItem(null);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
