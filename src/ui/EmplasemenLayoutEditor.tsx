import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Crosshair,
  Eye,
  Move,
  Plus,
  RotateCcw,
  Shield,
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
import { getCachedStationEmplasemen } from '../game/stationEmplasemen2D';
import { useGameStore } from '../store/useGameStore';

type EmplasemenSubTab = 'general' | 'policy' | 'tracks_platforms' | 'wesel_signals';

const SERVICE_META: Array<{ id: TrainServiceCategory; label: string; short: string }> = [
  { id: 'intercity', label: 'KA Jarak Jauh', short: 'KAJJ' },
  { id: 'commuter', label: 'KRL Commuter', short: 'KRL' },
  { id: 'freight', label: 'KA Barang', short: 'BRG' },
];

export function EmplasemenLayoutEditor({ stationId }: { stationId: string }) {
  const [subTab, setSubTab] = useState<EmplasemenSubTab>('general');
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [weselPickEnd, setWeselPickEnd] = useState<'left' | 'right'>('right');
  const [weselPickKind, setWeselPickKind] = useState<'auto' | CustomEmplasemenWeselSpec['kind']>('auto');
  const [weselFromSlot, setWeselFromSlot] = useState<number | null>(null);
  const game = useGameStore((s) => s.game);
  const mapOverrideRev = useGameStore((s) => s.trackEditor.mapOverrideRev);
  const highlightRuleId = useGameStore((s) => s.trackEditor.highlightRuleId);
  const setHighlightRuleId = useGameStore((s) => s.setHighlightRuleId);
  const updateStationOverride = useGameStore((s) => s.updateStationOverride);
  const resetStationToDefault = useGameStore((s) => s.resetStationToDefault);
  const deleteCustomStation = useGameStore((s) => s.deleteCustomStation);
  const updateStationEmplasemenOverride = useGameStore((s) => s.updateStationEmplasemenOverride);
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

  // Snapshot resolved layout into override before mutating tracks/platforms/wesels
  const mutateLayout = (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved = false
  ) => {
    updateStationEmplasemenOverride(station.id, (prev) => {
      const next: CustomStationEmplasemenOverride = { ...prev };
      if (seedFromResolved) {
        if (!next.tracks) {
          next.tracks = resolvedLayout.tracks.map((t) => ({ ...t }));
        }
        if (!next.platforms) {
          next.platforms = resolvedLayout.platforms.map((p) => ({
            ...p,
            servesTracks: [...p.servesTracks],
          }));
        }
        if (!next.wesels) {
          next.wesels = resolvedLayout.wesels.map((w) => ({ ...w }));
        }
      }
      return fn(next);
    });
  };

  // Current effective Layer 2 stationPolicy
  const effectivePolicy: StationAccessPolicy = station.stationPolicy ?? {
    allowedPassThrough: [...ALL_TRAIN_SERVICE_CATEGORIES],
    allowedStopping: station.isJunctionNode
      ? []
      : station.krlOnly
        ? ['commuter']
        : [...ALL_TRAIN_SERVICE_CATEGORIES],
  };

  const setStationPolicy = (nextPol: StationAccessPolicy | null) => {
    updateStationOverride(station.id, { stationPolicy: nextPol }, true);
  };

  const toggleStationService = (field: 'allowedPassThrough' | 'allowedStopping', cat: TrainServiceCategory) => {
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
        ? { ...resolvedLayout.integratedDepot, sidingLabels: [...resolvedLayout.integratedDepot.sidingLabels] }
        : null;

  const updateDepotConfig = (patch: Partial<CustomIntegratedDepotSpec>) => {
    const base: CustomIntegratedDepotSpec = currentDepot ?? {
      label: `Depo ${station.code}`,
      connectEnd: 'right',
      sidingLabels: ['D1', 'D2'],
      side: 'bottom',
      hasShed: true,
    };
    const nextDepot: CustomIntegratedDepotSpec = { ...base, ...patch };
    if (!station.hasDepot) {
      updateStationOverride(station.id, { hasDepot: true }, false);
    }
    mutateLayout((draft) => ({ ...draft, integratedDepot: nextDepot }));
  };

  const activeTracks: CustomEmplasemenTrackSpec[] =
    layoutOvr.tracks ?? resolvedLayout.tracks.map((t) => ({ ...t }));
  const activePlatforms: CustomEmplasemenPlatformSpec[] =
    layoutOvr.platforms ?? resolvedLayout.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] }));
  const activeWesels: CustomEmplasemenWeselSpec[] =
    layoutOvr.wesels ?? resolvedLayout.wesels.map((w) => ({ ...w }));
  const activeSignals: CustomEmplasemenSignalSpec[] = layoutOvr.signals ?? [];
  const activeRules: StationTrackRoutingRule[] = layoutOvr.trackRoutingRules ?? [];

  const passengerTrackNos = activeTracks
    .filter((t) => (t.role === 'mainline' || t.role === 'passing_loop') && t.trackNo !== undefined)
    .map((t) => t.trackNo!)
    .sort((a, b) => a - b);

  const addNewRoutingRule = () => {
    const newId = `RULE_${Date.now() % 100000}`;
    const defaultTrack = passengerTrackNos[0] ?? 1;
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

  const addTrack = (role: CustomEmplasemenTrackSpec['role']) => {
    mutateLayout((draft) => {
      const tracks = [...(draft.tracks ?? [])];
      const maxSlot = tracks.reduce((m, t) => Math.max(m, Math.abs(t.slotIndex)), 0.5);
      const nextSlot = Number((maxSlot + 1.0).toFixed(2));
      const isPass = role === 'mainline' || role === 'passing_loop';
      const maxTrackNo = tracks.reduce((m, t) => Math.max(m, t.trackNo ?? 0), 0);
      const nextNo = isPass ? maxTrackNo + 1 : undefined;
      const prefix =
        role === 'depot_siding'
          ? 'D'
          : role === 'freight_siding'
            ? 'K'
            : role === 'balai_yasa_siding'
              ? 'BY'
              : role === 'dead_end'
                ? 'B'
                : 'J';
      const label = isPass
        ? String(nextNo)
        : `${prefix}${tracks.filter((t) => t.role === role).length + 1}`;
      tracks.push({
        ...(nextNo !== undefined ? { trackNo: nextNo } : {}),
        label,
        role,
        slotIndex: nextSlot,
        connectsAt: role === 'dead_end' || role === 'depot_siding' ? 'right' : 'both',
      });
      return { ...draft, tracks };
    }, true);
  };

  const addPlatform = (kind: 'island' | 'side') => {
    mutateLayout((draft) => {
      const platforms = [...(draft.platforms ?? [])];
      platforms.push({
        id: `P_CUSTOM_${Date.now() % 10000}`,
        kind,
        slotCenter: 0,
        widthFactor: kind === 'island' ? 0.56 : 0.42,
        lengthFactor: 0.9,
        alongOffset: 0,
        servesTracks: passengerTrackNos.slice(0, kind === 'island' ? 2 : 1),
      });
      return { ...draft, platforms };
    }, true);
  };

  const addWesel = () => {
    mutateLayout((draft) => {
      const wesels = [...(draft.wesels ?? [])];
      wesels.push({
        id: `W${wesels.length + 1}`,
        end: 'right',
        kind: 'turnout',
        fromSlot: 0.5,
        toSlot: 1.5,
      });
      return { ...draft, wesels };
    }, true);
  };

  const addStationSignal = (kind: CustomEmplasemenSignalSpec['kind']) => {
    mutateLayout((draft) => {
      const signals = [...(draft.signals ?? [])];
      const prefix = kind === 'home' ? 'SM' : kind === 'shunt' ? 'SL' : 'SK';
      signals.push({
        id: `CSIG_${Date.now() % 10000}`,
        label: `${prefix}-${signals.length + 1}`,
        kind,
        end: 'right',
        alongRatio: kind === 'home' ? 1.15 : 0.9,
        acrossSlot: 0.8,
        facingSign: kind === 'home' ? -1 : 1,
      });
      return { ...draft, signals };
    });
  };

  return (
    <div className="te-section-stack">
      {/* Header badge */}
      <div className="te-entity-header">
        <div>
          <div className="te-entity-title">
            {station.name}{' '}
            <span className="te-badge-code">{station.code}</span>
            {station.isJunctionNode && <span className="te-badge-warn">WESEL</span>}
            {station.isDepotOnly && <span className="te-badge-code">DEPO MANDIRI</span>}
          </div>
          <div className="te-entity-sub mono">
            {station.lat.toFixed(5)}, {station.lng.toFixed(5)} · {incidentSegments.length} jalur terhubung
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

      {/* Sub-tabs */}
      <div className="te-subtabs">
        <button
          type="button"
          className={subTab === 'general' ? 'active' : ''}
          onClick={() => setSubTab('general')}
        >
          Umum & Depo
        </button>
        <button
          type="button"
          className={subTab === 'policy' ? 'active' : ''}
          onClick={() => setSubTab('policy')}
        >
          Policy & Jalur
        </button>
        <button
          type="button"
          className={subTab === 'tracks_platforms' ? 'active' : ''}
          onClick={() => setSubTab('tracks_platforms')}
        >
          Track & Peron
        </button>
        <button
          type="button"
          className={subTab === 'wesel_signals' ? 'active' : ''}
          onClick={() => setSubTab('wesel_signals')}
        >
          Wesel & Sinyal
        </button>
      </div>

      {/* TAB 1: UMUM & DEPO */}
      {subTab === 'general' && (
        <div className="te-tab-body">
          <div className="te-field-grid">
            <label className="te-field">
              <span>Nama Stasiun / Simpul</span>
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

          <div className="te-field-grid">
            <label className="te-field">
              <span>Kelas Stasiun</span>
              <select
                value={station.stationClass}
                onChange={(e) =>
                  updateStationOverride(
                    station.id,
                    { stationClass: e.target.value as 'besar' | 'menengah' | 'kecil' },
                    true
                  )
                }
              >
                <option value="kecil">Kecil / Halte</option>
                <option value="menengah">Menengah</option>
                <option value="besar">Besar / Hub</option>
              </select>
            </label>
            <label className="te-field">
              <span>Jumlah Jalur Peron ({station.platformCount ?? 2})</span>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={station.platformCount ?? 2}
                onChange={(e) =>
                  updateStationOverride(station.id, { platformCount: Number(e.target.value) }, true)
                }
              />
            </label>
          </div>

          <div className="te-check-row">
            <label>
              <input
                type="checkbox"
                checked={Boolean(station.isJunctionNode)}
                onChange={(e) =>
                  updateStationOverride(station.id, { isJunctionNode: e.target.checked }, true)
                }
              />
              <span>Simpul Wesel Murni (tanpa peron / selalu LS)</span>
            </label>
          </div>

          {/* Depo Configuration */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                <Warehouse size={13} /> Fasilitas Depo Stabling
              </span>
              <label className="te-switch">
                <input
                  type="checkbox"
                  checked={Boolean(station.hasDepot)}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    updateStationOverride(station.id, { hasDepot: enabled }, true);
                    if (enabled && !currentDepot) {
                      mutateLayout((draft) => ({
                        ...draft,
                        integratedDepot: {
                          label: `Depo ${station.code}`,
                          connectEnd: 'right',
                          sidingLabels: ['D1', 'D2'],
                          side: 'bottom',
                          hasShed: true,
                        },
                      }));
                    } else if (!enabled) {
                      mutateLayout((draft) => ({ ...draft, integratedDepot: null }));
                    }
                  }}
                />
                <span>{station.hasDepot ? 'Aktif' : 'Nonaktif'}</span>
              </label>
            </div>
            {station.hasDepot && (
              <div className="te-card-body">
                <label className="te-field">
                  <span>Tipe Layanan Depo</span>
                  <select
                    value={
                      station.depotType ??
                      (['DP', 'MRI', 'BKD', 'BOO'].includes(station.id)
                        ? station.id === 'BKD'
                          ? 'krl'
                          : 'mixed'
                        : 'intercity')
                    }
                    onChange={(e) =>
                      updateStationOverride(
                        station.id,
                        { depotType: e.target.value as 'intercity' | 'krl' | 'mixed' },
                        true
                      )
                    }
                  >
                    <option value="mixed">Campuran (KAJJ + KRL)</option>
                    <option value="krl">Depo Khusus KRL (LAA 1500V)</option>
                    <option value="intercity">Depo Lokomotif / KAJJ</option>
                  </select>
                </label>

                <div className="te-field-grid">
                  <label className="te-field">
                    <span>Sisi Depo</span>
                    <select
                      value={currentDepot?.side ?? 'bottom'}
                      onChange={(e) =>
                        updateDepotConfig({ side: e.target.value as 'top' | 'bottom' })
                      }
                    >
                      <option value="top">Atas / Utara</option>
                      <option value="bottom">Bawah / Selatan</option>
                    </select>
                  </label>
                  <label className="te-field">
                    <span>Ujung Sambung</span>
                    <select
                      value={currentDepot?.connectEnd ?? 'right'}
                      onChange={(e) =>
                        updateDepotConfig({ connectEnd: e.target.value as 'left' | 'right' })
                      }
                    >
                      <option value="left">Kiri / Barat</option>
                      <option value="right">Kanan / Timur</option>
                    </select>
                  </label>
                </div>

                {!station.isDepotOnly && (
                  <div className="te-preset-row">
                    {(
                      [
                        ['Barat Laut', 'top', 'left'],
                        ['Timur Laut', 'top', 'right'],
                        ['Barat Daya', 'bottom', 'left'],
                        ['Tenggara', 'bottom', 'right'],
                      ] as const
                    ).map(([lbl, side, end]) => (
                      <button
                        key={lbl}
                        type="button"
                        className={`te-chip ${
                          (currentDepot?.side ?? 'bottom') === side &&
                          (currentDepot?.connectEnd ?? 'right') === end
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => updateDepotConfig({ side, connectEnd: end })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}

                <label className="te-field">
                  <span>
                    Jumlah Jalur Depo ({currentDepot?.sidingLabels.length ?? 2}:{' '}
                    {(currentDepot?.sidingLabels ?? ['D1', 'D2']).join(', ')})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={currentDepot?.sidingLabels.length ?? 2}
                    onChange={(e) => {
                      const cnt = Number(e.target.value);
                      updateDepotConfig({
                        sidingLabels: Array.from({ length: cnt }, (_, i) => `D${i + 1}`),
                      });
                    }}
                  />
                </label>
                <div className="te-check-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={currentDepot?.hasShed ?? true}
                      onChange={(e) => updateDepotConfig({ hasShed: e.target.checked })}
                    />
                    <span>Bangunan Hanggar / Los Depo</span>
                  </label>
                </div>

                {/* Build New Track Connected to Depo + Relocate / Detach Depo Controls */}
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
                      <Move size={12} /> Geser Lokasi Depo di Peta
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="te-btn-ghost"
                      onClick={() => detachDepotToStandaloneAction(station.id)}
                      title="Pisahkan depo dari stasiun ini jadi Depo Mandiri + otomatis buatkan jalur aksesnya agar bisa digeser bebas di peta!"
                    >
                      <Move size={12} /> Pisahkan Jadi Depo Mandiri
                    </button>
                  )}
                </div>

                {/* Transfer Depo to Another Station */}
                <div className="te-item-card" style={{ marginTop: 4 }}>
                  <div className="te-mini-heading">
                    <ArrowRightLeft size={11} style={{ verticalAlign: '-1px' }} /> Pindahkan Depo &
                    Armada ke Stasiun Lain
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
                            {s.name} ({s.code}){s.hasDepot ? ' [Sudah ada Depo]' : ''}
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

                {/* Quick list of tracks connected to this Depo / Station */}
                {incidentSegments.length > 0 && (
                  <div className="te-throat-list">
                    <div className="te-mini-heading">
                      Jalur Terhubung ({incidentSegments.length}) — klik untuk ubah kurva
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
                            ↔ {other?.code ?? otherId} ({seg.distanceKm}km{seg.isElectrified ? ' ⚡' : ''})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Corridor orientation & per-segment throat offsets */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Orientasi & Sambungan Percabangan</span>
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
                  Auto
                </button>
              )}
            </div>
            <div className="te-card-body">
              <label className="te-field">
                <span>
                  Sudut Koridor Emplasemen:{' '}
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

              {incidentSegments.length > 0 && (() => {
                const liveEmp = getCachedStationEmplasemen(game, station.id);
                const maxThroat = Math.max(1.44, Number(((liveEmp?.totalHalfWidth ?? 1.44) + 0.18).toFixed(2)));
                return (
                  <div className="te-throat-list">
                    <div className="te-mini-heading">Geser Posisi Throat Cabang (world px)</div>
                    {incidentSegments.map((seg) => {
                      const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
                      const otherCode = game.stations[otherId]?.code ?? otherId;
                      const val = layoutOvr.throatAcrossBySegId?.[seg.id] ?? 0;
                      return (
                        <label key={seg.id} className="te-field">
                          <span>
                            Arah {otherCode} ({val >= 0 ? '+' : ''}
                            {val.toFixed(2)})
                          </span>
                          <input
                            type="range"
                            min={-maxThroat}
                            max={maxThroat}
                            step={0.09}
                            value={Math.max(-maxThroat, Math.min(maxThroat, val))}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              mutateLayout((draft) => ({
                                ...draft,
                                throatAcrossBySegId: {
                                  ...(draft.throatAcrossBySegId ?? {}),
                                  [seg.id]: nextVal,
                                },
                              }));
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                );
              })()}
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
                  ? 'Hapus stasiun/wesel buatan ini'
                  : 'Hapus stasiun & segmen terkait dari peta aktif'
              }
            >
              <Trash2 size={12} /> Hapus
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: POLICY & JALUR KA (LAYER 2 + LAYER 3) */}
      {subTab === 'policy' && (
        <div className="te-tab-body">
          {/* Layer 2 */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">
                <Shield size={13} /> Layer 2: Akses & Pemberhentian Stasiun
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
              <div className="te-hint">
                Jika <b>Melintas</b> aktif namun <b>Berhenti</b> nonaktif, kereta otomatis berjalan
                langsung (<b>LS</b>).
              </div>
            </div>
          </div>

          {/* Layer 3 */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Layer 3: Aturan Jalur Emplasemen</span>
              <button type="button" className="te-mini-btn" onClick={addNewRoutingRule}>
                <Plus size={12} /> Tambah Rule
              </button>
            </div>
            <div className="te-card-body">
              {activeRules.length === 0 ? (
                <div className="te-empty-hint">
                  Belum ada aturan jalur khusus. Tambahkan rule untuk menentukan jalur prioritas /
                  terlarang per jenis KA, arah datang, atau tujuan berikutnya!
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

                        <div className="te-field-grid">
                          <label className="te-field">
                            <span>Layanan</span>
                            <select
                              value={rule.serviceType ?? 'all'}
                              onChange={(e) =>
                                updateRule(rule.id, {
                                  serviceType: e.target.value as 'all' | TrainServiceCategory,
                                })
                              }
                            >
                              <option value="all">Semua KA</option>
                              <option value="intercity">KAJJ</option>
                              <option value="commuter">KRL</option>
                              <option value="freight">Barang</option>
                            </select>
                          </label>
                          <label className="te-field">
                            <span>Mode Singgah</span>
                            <select
                              value={rule.stopMode ?? 'any'}
                              onChange={(e) =>
                                updateRule(rule.id, {
                                  stopMode: e.target.value as 'any' | 'stopping' | 'pass_through',
                                })
                              }
                            >
                              <option value="any">Semua</option>
                              <option value="stopping">Berhenti</option>
                              <option value="pass_through">Melintas (LS)</option>
                            </select>
                          </label>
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
                                    ⚠ Segmen lama ({rule.segmentId} — sudah dihapus)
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
                          <div className="te-pill-wrap">
                            {passengerTrackNos.map((tn) => {
                              const active = rule.preferredTracks.includes(tn);
                              return (
                                <button
                                  key={tn}
                                  type="button"
                                  className={`te-track-pill ${active ? 'is-pref' : ''}`}
                                  onClick={() => {
                                    const nextPref = active
                                      ? rule.preferredTracks.filter((x) => x !== tn)
                                      : [...rule.preferredTracks, tn];
                                    const nextForb = (rule.forbiddenTracks ?? []).filter(
                                      (x) => x !== tn
                                    );
                                    updateRule(rule.id, {
                                      preferredTracks: nextPref,
                                      forbiddenTracks: nextForb,
                                    });
                                  }}
                                >
                                  J{tn}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="te-track-picker">
                          <span className="te-mini-heading">
                            Jalur Terlarang (Merah):{' '}
                            {(rule.forbiddenTracks ?? []).join(', ') || '-'}
                          </span>
                          <div className="te-pill-wrap">
                            {passengerTrackNos.map((tn) => {
                              const active = (rule.forbiddenTracks ?? []).includes(tn);
                              return (
                                <button
                                  key={tn}
                                  type="button"
                                  className={`te-track-pill ${active ? 'is-forb' : ''}`}
                                  onClick={() => {
                                    const curForb = rule.forbiddenTracks ?? [];
                                    const nextForb = active
                                      ? curForb.filter((x) => x !== tn)
                                      : [...curForb, tn];
                                    const nextPref = rule.preferredTracks.filter((x) => x !== tn);
                                    updateRule(rule.id, {
                                      preferredTracks: nextPref,
                                      forbiddenTracks: nextForb,
                                    });
                                  }}
                                >
                                  J{tn}
                                </button>
                              );
                            })}
                          </div>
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

      {/* TAB 3: TRACK & PERON ADJUSTABLE */}
      {subTab === 'tracks_platforms' && (
        <div className="te-tab-body">
          {/* Emplasemen Tracks */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Jalur Emplasemen ({activeTracks.length})</span>
              <div className="te-btn-group">
                <button type="button" className="te-mini-btn" onClick={() => addTrack('passing_loop')}>
                  + Loop
                </button>
                <button type="button" className="te-mini-btn" onClick={() => addTrack('dead_end')}>
                  + Buntu
                </button>
                <button type="button" className="te-mini-btn" onClick={() => addTrack('freight_siding')}>
                  + Kargo
                </button>
              </div>
            </div>
            <div className="te-card-body">
              {activeTracks.map((trk, idx) => (
                <div key={`${trk.label}_${idx}`} className="te-item-card">
                  <div className="te-item-top">
                    <input
                      type="text"
                      className="te-short-input"
                      value={trk.label}
                      onChange={(e) =>
                        mutateLayout((draft) => {
                          const list = [...(draft.tracks ?? [])];
                          list[idx] = { ...list[idx], label: e.target.value };
                          return { ...draft, tracks: list };
                        }, true)
                      }
                    />
                    <select
                      value={trk.role}
                      onChange={(e) =>
                        mutateLayout((draft) => {
                          const list = [...(draft.tracks ?? [])];
                          list[idx] = {
                            ...list[idx],
                            role: e.target.value as CustomEmplasemenTrackSpec['role'],
                          };
                          return { ...draft, tracks: list };
                        }, true)
                      }
                    >
                      <option value="mainline">Utama (Mainline)</option>
                      <option value="passing_loop">Belok (Loop)</option>
                      <option value="dead_end">Buntu (Stub)</option>
                      <option value="depot_siding">Depo</option>
                      <option value="freight_siding">Barang</option>
                      <option value="balai_yasa_siding">Balai Yasa</option>
                    </select>
                    <button
                      type="button"
                      className="te-tiny-btn danger"
                      onClick={() =>
                        mutateLayout((draft) => {
                          const list = (draft.tracks ?? []).filter((_, i) => i !== idx);
                          return { ...draft, tracks: list };
                        }, true)
                      }
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div className="te-field-grid">
                    <label className="te-field">
                      <span>Posisi Slot ({trk.slotIndex.toFixed(2)})</span>
                      <input
                        type="range"
                        min={-4.5}
                        max={4.5}
                        step={0.25}
                        value={trk.slotIndex}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.tracks ?? [])];
                            list[idx] = { ...list[idx], slotIndex: Number(e.target.value) };
                            return { ...draft, tracks: list };
                          }, true)
                        }
                      />
                    </label>
                    <label className="te-field">
                      <span>Koneksi Ujung</span>
                      <select
                        value={trk.connectsAt}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.tracks ?? [])];
                            list[idx] = {
                              ...list[idx],
                              connectsAt: e.target.value as 'both' | 'left' | 'right',
                            };
                            return { ...draft, tracks: list };
                          }, true)
                        }
                      >
                        <option value="both">Kiri & Kanan</option>
                        <option value="left">Kiri Saja</option>
                        <option value="right">Kanan Saja</option>
                      </select>
                    </label>
                  </div>
                  {/* Per-track service whitelist */}
                  <div className="te-pill-wrap">
                    <span className="te-mini-label">Boleh:</span>
                    {SERVICE_META.map((svc) => {
                      const curAllowed = trk.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
                      const active = curAllowed.includes(svc.id);
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          className={`te-track-pill ${active ? 'is-pref' : ''}`}
                          onClick={() =>
                            mutateLayout((draft) => {
                              const list = [...(draft.tracks ?? [])];
                              const base = list[idx].allowedServices ?? [
                                ...ALL_TRAIN_SERVICE_CATEGORIES,
                              ];
                              const next = active
                                ? base.filter((x) => x !== svc.id)
                                : [...base, svc.id];
                              list[idx] = { ...list[idx], allowedServices: next };
                              return { ...draft, tracks: list };
                            }, true)
                          }
                        >
                          {svc.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Adjustable Platforms */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Peron Adjustable ({activePlatforms.length})</span>
              <div className="te-btn-group">
                <button type="button" className="te-mini-btn" onClick={() => addPlatform('island')}>
                  + Pulau
                </button>
                <button type="button" className="te-mini-btn" onClick={() => addPlatform('side')}>
                  + Sisi
                </button>
              </div>
            </div>
            <div className="te-card-body">
              {activePlatforms.map((plat, idx) => (
                <div key={plat.id} className="te-item-card">
                  <div className="te-item-top">
                    <span className="te-badge-code">Peron {idx + 1}</span>
                    <select
                      value={plat.kind}
                      onChange={(e) =>
                        mutateLayout((draft) => {
                          const list = [...(draft.platforms ?? [])];
                          list[idx] = { ...list[idx], kind: e.target.value as 'island' | 'side' };
                          return { ...draft, platforms: list };
                        }, true)
                      }
                    >
                      <option value="island">Pulau (Island)</option>
                      <option value="side">Sisi (Side)</option>
                    </select>
                    <button
                      type="button"
                      className="te-tiny-btn danger"
                      onClick={() =>
                        mutateLayout((draft) => ({
                          ...draft,
                          platforms: (draft.platforms ?? []).filter((_, i) => i !== idx),
                        }), true)
                      }
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>

                  <div className="te-field-grid">
                    <label className="te-field">
                      <span>Posisi Lateral ({plat.slotCenter.toFixed(2)})</span>
                      <input
                        type="range"
                        min={-4.5}
                        max={4.5}
                        step={0.1}
                        value={plat.slotCenter}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.platforms ?? [])];
                            list[idx] = { ...list[idx], slotCenter: Number(e.target.value) };
                            return { ...draft, platforms: list };
                          }, true)
                        }
                      />
                    </label>
                    <label className="te-field">
                      <span>Geser Memanjang ({Math.round((plat.alongOffset ?? 0) * 100)}%)</span>
                      <input
                        type="range"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={plat.alongOffset ?? 0}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.platforms ?? [])];
                            list[idx] = { ...list[idx], alongOffset: Number(e.target.value) };
                            return { ...draft, platforms: list };
                          }, true)
                        }
                      />
                    </label>
                  </div>

                  <div className="te-field-grid">
                    <label className="te-field">
                      <span>Lebar ({Math.round(plat.widthFactor * 100)}%)</span>
                      <input
                        type="range"
                        min={0.25}
                        max={1.4}
                        step={0.05}
                        value={plat.widthFactor}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.platforms ?? [])];
                            list[idx] = { ...list[idx], widthFactor: Number(e.target.value) };
                            return { ...draft, platforms: list };
                          }, true)
                        }
                      />
                    </label>
                    <label className="te-field">
                      <span>Panjang ({Math.round((plat.lengthFactor ?? 0.9) * 100)}%)</span>
                      <input
                        type="range"
                        min={0.35}
                        max={1.25}
                        step={0.05}
                        value={plat.lengthFactor ?? 0.9}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.platforms ?? [])];
                            list[idx] = { ...list[idx], lengthFactor: Number(e.target.value) };
                            return { ...draft, platforms: list };
                          }, true)
                        }
                      />
                    </label>
                  </div>

                  <div className="te-pill-wrap">
                    <span className="te-mini-label">Melayani:</span>
                    {passengerTrackNos.map((tn) => {
                      const active = plat.servesTracks.includes(tn);
                      return (
                        <button
                          key={tn}
                          type="button"
                          className={`te-track-pill ${active ? 'is-pref' : ''}`}
                          onClick={() =>
                            mutateLayout((draft) => {
                              const list = [...(draft.platforms ?? [])];
                              const nextServes = active
                                ? list[idx].servesTracks.filter((x) => x !== tn)
                                : [...list[idx].servesTracks, tn].sort((a, b) => a - b);
                              list[idx] = { ...list[idx], servesTracks: nextServes };
                              return { ...draft, platforms: list };
                            }, true)
                          }
                        >
                          J{tn}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WESEL & SINYAL EMPLASEMEN */}
      {subTab === 'wesel_signals' && (() => {
        const sortedTracks = [...activeTracks].sort((a, b) => a.slotIndex - b.slotIndex);
        const trackLabelForSlot = (slot: number): string => {
          const hit = sortedTracks.find((t) => Math.abs(t.slotIndex - slot) < 0.08);
          return hit ? `${hit.label} (${hit.slotIndex.toFixed(1)})` : `Slot ${slot.toFixed(1)}`;
        };
        const handleDiagramTrackClick = (trk: CustomEmplasemenTrackSpec) => {
          if (weselFromSlot === null) {
            setWeselFromSlot(trk.slotIndex);
            return;
          }
          if (Math.abs(weselFromSlot - trk.slotIndex) < 0.05) {
            setWeselFromSlot(null);
            return;
          }
          const fromTrk = sortedTracks.find((t) => Math.abs(t.slotIndex - weselFromSlot) < 0.05);
          const inferredKind: CustomEmplasemenWeselSpec['kind'] =
            weselPickKind !== 'auto'
              ? weselPickKind
              : trk.role === 'depot_siding' || fromTrk?.role === 'depot_siding'
                ? 'depot_lead'
                : trk.role === 'freight_siding' || fromTrk?.role === 'freight_siding'
                  ? 'freight_lead'
                  : trk.role === 'balai_yasa_siding' || fromTrk?.role === 'balai_yasa_siding'
                    ? 'balai_yasa_lead'
                    : 'turnout';
          mutateLayout((draft) => {
            const wesels = [...(draft.wesels ?? [])];
            wesels.push({
              id: `W${wesels.length + 1}_${weselPickEnd === 'left' ? 'L' : 'R'}`,
              end: weselPickEnd,
              kind: inferredKind,
              fromSlot: weselFromSlot,
              toSlot: trk.slotIndex,
              ...(typeof trk.trackNo === 'number' ? { targetTrackNo: trk.trackNo } : {}),
              targetLabel: trk.label,
            });
            return { ...draft, wesels };
          }, true);
          setWeselFromSlot(null);
        };

        const rowH = 22;
        const svgH = Math.max(80, sortedTracks.length * rowH + 22);
        const slotY = (slot: number): number => {
          const idx = sortedTracks.findIndex((t) => Math.abs(t.slotIndex - slot) < 0.08);
          if (idx >= 0) return 14 + idx * rowH;
          if (sortedTracks.length <= 1) return svgH * 0.5;
          const minS = sortedTracks[0].slotIndex;
          const maxS = sortedTracks[sortedTracks.length - 1].slotIndex;
          const span = Math.max(0.5, maxS - minS);
          return 14 + ((slot - minS) / span) * ((sortedTracks.length - 1) * rowH);
        };

        return (
        <div className="te-tab-body">
          {/* Interactive Click-From -> Click-Destination Wesel Diagram (Zero Slot Number Limits!) */}
          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Pasang Wesel Cepat (Klik Asal → Klik Tujuan)</span>
              {weselFromSlot !== null && (
                <button
                  type="button"
                  className="te-mini-btn"
                  onClick={() => setWeselFromSlot(null)}
                >
                  Batal
                </button>
              )}
            </div>
            <div className="te-card-body">
              <div className="te-field-grid">
                <div className="te-seg-control">
                  <button
                    type="button"
                    className={weselPickEnd === 'left' ? 'active' : ''}
                    onClick={() => setWeselPickEnd('left')}
                  >
                    Ujung Kiri
                  </button>
                  <button
                    type="button"
                    className={weselPickEnd === 'right' ? 'active' : ''}
                    onClick={() => setWeselPickEnd('right')}
                  >
                    Ujung Kanan
                  </button>
                </div>
                <select
                  value={weselPickKind}
                  onChange={(e) =>
                    setWeselPickKind(e.target.value as 'auto' | CustomEmplasemenWeselSpec['kind'])
                  }
                >
                  <option value="auto">Jenis: Otomatis</option>
                  <option value="turnout">Wesel Belok</option>
                  <option value="scissor_upper">Inggris Atas</option>
                  <option value="scissor_lower">Inggris Bawah</option>
                  <option value="depot_lead">Masuk Depo</option>
                  <option value="freight_lead">Masuk Barang</option>
                </select>
              </div>

              <div className="te-hint" style={{ marginBottom: 4 }}>
                {weselFromSlot === null ? (
                  <>
                    <b>Langkah 1:</b> Klik <b>jalur ASAL</b> pada diagram di bawah (mendukung semua
                    jalur termasuk 12 jalur &amp; Depo tanpa batas angka slot).
                  </>
                ) : (
                  <>
                    <b>Langkah 2:</b> Asal terpilih: <b>{trackLabelForSlot(weselFromSlot)}</b> —
                    sekarang klik <b>jalur TUJUAN</b> untuk memasang wesel di sisi{' '}
                    <b>{weselPickEnd === 'left' ? 'Kiri' : 'Kanan'}</b>!
                  </>
                )}
              </div>

              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.72)',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  borderRadius: 8,
                  padding: '4px 2px',
                  overflowX: 'auto',
                }}
              >
                <svg
                  viewBox={`0 0 280 ${svgH}`}
                  style={{ width: '100%', height: Math.min(260, svgH), display: 'block' }}
                >
                  {/* Active side throat highlight */}
                  <rect
                    x={weselPickEnd === 'left' ? 4 : 212}
                    y={4}
                    width={64}
                    height={svgH - 8}
                    rx={6}
                    fill="rgba(56, 189, 248, 0.12)"
                    stroke="rgba(56, 189, 248, 0.35)"
                    strokeDasharray="3 3"
                  />

                  {/* Existing wesels rendered between tracks */}
                  {activeWesels.map((w, i) => {
                    const y1 = slotY(w.fromSlot);
                    const y2 = slotY(w.toSlot);
                    const xFrom = w.end === 'left' ? 18 : 262;
                    const xTo = w.end === 'left' ? 58 : 222;
                    const stroke =
                      w.kind === 'depot_lead'
                        ? '#38bdf8'
                        : w.kind === 'freight_lead'
                          ? '#f59e0b'
                          : '#fbbf24';
                    return (
                      <line
                        key={`wsvg_${w.id}_${i}`}
                        x1={xFrom}
                        y1={y1}
                        x2={xTo}
                        y2={y2}
                        stroke={stroke}
                        strokeWidth={2}
                        strokeOpacity={0.85}
                      />
                    );
                  })}

                  {/* Clickable track rows */}
                  {sortedTracks.map((trk, idx) => {
                    const y = 14 + idx * rowH;
                    const isFrom =
                      weselFromSlot !== null && Math.abs(weselFromSlot - trk.slotIndex) < 0.05;
                    const lineColor = isFrom
                      ? '#22d3ee'
                      : trk.role === 'mainline'
                        ? '#e2e8f0'
                        : trk.role === 'depot_siding'
                          ? '#38bdf8'
                          : trk.role === 'freight_siding'
                            ? '#fb923c'
                            : '#94a3b8';
                    return (
                      <g
                        key={`tsvg_${trk.label}_${idx}`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleDiagramTrackClick(trk)}
                      >
                        <rect
                          x={6}
                          y={y - 9}
                          width={268}
                          height={18}
                          rx={4}
                          fill={isFrom ? 'rgba(34, 211, 238, 0.22)' : 'transparent'}
                        />
                        <line
                          x1={16}
                          y1={y}
                          x2={264}
                          y2={y}
                          stroke={lineColor}
                          strokeWidth={isFrom ? 4 : trk.role === 'mainline' ? 3 : 2.2}
                          strokeLinecap="round"
                        />
                        <rect
                          x={106}
                          y={y - 7}
                          width={68}
                          height={14}
                          rx={3}
                          fill={isFrom ? '#0891b2' : '#1e293b'}
                          stroke={isFrom ? '#67e8f9' : 'rgba(148,163,184,0.4)'}
                          strokeWidth={1}
                        />
                        <text
                          x={140}
                          y={y + 3.5}
                          textAnchor="middle"
                          fontSize={9}
                          fontWeight={700}
                          fill={isFrom ? '#ffffff' : '#e2e8f0'}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {isFrom ? `ASAL: ${trk.label}` : trk.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Daftar Wesel Emplasemen ({activeWesels.length})</span>
              <button type="button" className="te-mini-btn" onClick={addWesel}>
                <Plus size={12} /> Manual
              </button>
            </div>
            <div className="te-card-body">
              {activeWesels.map((w, idx) => (
                <div key={`${w.id}_${idx}`} className="te-item-card">
                  <div className="te-item-top">
                    <span className="te-badge-code">{w.id}</span>
                    <select
                      value={w.end}
                      onChange={(e) =>
                        mutateLayout((draft) => {
                          const list = [...(draft.wesels ?? [])];
                          list[idx] = { ...list[idx], end: e.target.value as 'left' | 'right' };
                          return { ...draft, wesels: list };
                        }, true)
                      }
                    >
                      <option value="left">Ujung Kiri</option>
                      <option value="right">Ujung Kanan</option>
                    </select>
                    <select
                      value={w.kind}
                      onChange={(e) =>
                        mutateLayout((draft) => {
                          const list = [...(draft.wesels ?? [])];
                          list[idx] = {
                            ...list[idx],
                            kind: e.target.value as CustomEmplasemenWeselSpec['kind'],
                          };
                          return { ...draft, wesels: list };
                        }, true)
                      }
                    >
                      <option value="turnout">Wesel Belok</option>
                      <option value="scissor_upper">Inggris Atas</option>
                      <option value="scissor_lower">Inggris Bawah</option>
                      <option value="depot_lead">Masuk Depo</option>
                      <option value="freight_lead">Masuk Barang</option>
                      <option value="balai_yasa_lead">Masuk Balai Yasa</option>
                    </select>
                    <button
                      type="button"
                      className="te-tiny-btn danger"
                      onClick={() =>
                        mutateLayout((draft) => ({
                          ...draft,
                          wesels: (draft.wesels ?? []).filter((_, i) => i !== idx),
                        }), true)
                      }
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div className="te-field-grid">
                    <label className="te-field">
                      <span>Dari Jalur</span>
                      <select
                        value={String(w.fromSlot)}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          mutateLayout((draft) => {
                            const list = [...(draft.wesels ?? [])];
                            list[idx] = { ...list[idx], fromSlot: val };
                            return { ...draft, wesels: list };
                          }, true);
                        }}
                      >
                        {!sortedTracks.some((t) => Math.abs(t.slotIndex - w.fromSlot) < 0.05) && (
                          <option value={String(w.fromSlot)}>Slot {w.fromSlot.toFixed(2)}</option>
                        )}
                        {sortedTracks.map((t, ti) => (
                          <option key={`f_${t.label}_${ti}`} value={String(t.slotIndex)}>
                            Jalur {t.label} (slot {t.slotIndex.toFixed(1)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="te-field">
                      <span>Ke Jalur</span>
                      <select
                        value={String(w.toSlot)}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const hit = sortedTracks.find((t) => Math.abs(t.slotIndex - val) < 0.05);
                          mutateLayout((draft) => {
                            const list = [...(draft.wesels ?? [])];
                            list[idx] = {
                              ...list[idx],
                              toSlot: val,
                              ...(typeof hit?.trackNo === 'number'
                                ? { targetTrackNo: hit.trackNo }
                                : {}),
                              ...(hit ? { targetLabel: hit.label } : {}),
                            };
                            return { ...draft, wesels: list };
                          }, true);
                        }}
                      >
                        {!sortedTracks.some((t) => Math.abs(t.slotIndex - w.toSlot) < 0.05) && (
                          <option value={String(w.toSlot)}>Slot {w.toSlot.toFixed(2)}</option>
                        )}
                        {sortedTracks.map((t, ti) => (
                          <option key={`t_${t.label}_${ti}`} value={String(t.slotIndex)}>
                            Jalur {t.label} (slot {t.slotIndex.toFixed(1)})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="te-card">
            <div className="te-card-head">
              <span className="te-card-title">Lampu Sinyal Tambahan ({activeSignals.length})</span>
              <div className="te-btn-group">
                <button
                  type="button"
                  className="te-mini-btn"
                  onClick={() => addStationSignal('starter')}
                >
                  + SK
                </button>
                <button
                  type="button"
                  className="te-mini-btn"
                  onClick={() => addStationSignal('home')}
                >
                  + SM
                </button>
                <button
                  type="button"
                  className="te-mini-btn"
                  onClick={() => addStationSignal('shunt')}
                >
                  + SL
                </button>
              </div>
            </div>
            <div className="te-card-body">
              {activeSignals.length === 0 ? (
                <div className="te-empty-hint">
                  Sinyal standar SK/SM/SL sudah terpasang otomatis. Tambahkan sinyal ekstra jika
                  diperlukan.
                </div>
              ) : (
                activeSignals.map((sig, idx) => (
                  <div key={sig.id} className="te-item-card">
                    <div className="te-item-top">
                      <input
                        type="text"
                        className="te-short-input"
                        value={sig.label}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.signals ?? [])];
                            list[idx] = { ...list[idx], label: e.target.value };
                            return { ...draft, signals: list };
                          })
                        }
                      />
                      <select
                        value={sig.kind}
                        onChange={(e) =>
                          mutateLayout((draft) => {
                            const list = [...(draft.signals ?? [])];
                            list[idx] = {
                              ...list[idx],
                              kind: e.target.value as CustomEmplasemenSignalSpec['kind'],
                            };
                            return { ...draft, signals: list };
                          })
                        }
                      >
                        <option value="starter">SK (Keluar)</option>
                        <option value="home">SM (Masuk)</option>
                        <option value="shunt">SL (Langsir)</option>
                      </select>
                      <button
                        type="button"
                        className="te-tiny-btn danger"
                        onClick={() =>
                          mutateLayout((draft) => ({
                            ...draft,
                            signals: (draft.signals ?? []).filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <div className="te-field-grid">
                      <label className="te-field">
                        <span>Posisi Memanjang ({Math.round(sig.alongRatio * 100)}%)</span>
                        <input
                          type="range"
                          min={-1.4}
                          max={1.4}
                          step={0.05}
                          value={sig.alongRatio}
                          onChange={(e) =>
                            mutateLayout((draft) => {
                              const list = [...(draft.signals ?? [])];
                              list[idx] = { ...list[idx], alongRatio: Number(e.target.value) };
                              return { ...draft, signals: list };
                            })
                          }
                        />
                      </label>
                      <label className="te-field">
                        <span>Slot Lateral ({sig.acrossSlot.toFixed(2)})</span>
                        <input
                          type="range"
                          min={-8}
                          max={8}
                          step={0.1}
                          value={sig.acrossSlot}
                          onChange={(e) =>
                            mutateLayout((draft) => {
                              const list = [...(draft.signals ?? [])];
                              list[idx] = { ...list[idx], acrossSlot: Number(e.target.value) };
                              return { ...draft, signals: list };
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
