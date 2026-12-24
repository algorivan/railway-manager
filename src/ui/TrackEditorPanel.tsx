import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronRight,
  Copy,
  Download,
  Gauge,
  GitBranch,
  History,
  Info,
  LayoutGrid,
  Maximize2,
  Move,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Shield,
  Spline,
  TrafficCone,
  Trash2,
  Undo2,
  Upload,
  Waypoints,
  X,
} from 'lucide-react';
import { getSegmentBlockCount } from '../sim/blockSignaling';
import {
  ALL_TRAIN_SERVICE_CATEGORIES,
  exportMapOverridesAsTypeScriptSnippet,
  getActiveMapOverrides,
} from '../sim/mapOverrides';
import type {
  CustomBlockSignalSpec,
  CustomSpeedZoneSpec,
  SegmentAccessPolicy,
  TrainServiceCategory,
} from '../sim/types';
import {
  computeSegmentMaxBendAngleDeg,
  resolveEmplasemenDeckContext,
} from '../game/trackEditorOverlay';
import { getSegmentEndpointThroatAnchor } from '../game/stationEmplasemen2D';
import {
  useGameStore,
  type TrackBuildMode,
  type TrackEditorTool,
} from '../store/useGameStore';
import { EmplasemenLayoutEditor } from './EmplasemenLayoutEditor';
import { StationVduEditor } from './StationVduEditor';
import {
  CsBulldozeIllus,
  CsCurveIllus,
  CsFreeformIllus,
  CsStraightIllus,
  CsUpgradeIllus,
  GradeFlatIllus,
  GradeMountainIllus,
  SnapAngleIllus,
  SnapChainIllus,
  SnapGuideIllus,
  SnapLengthIllus,
  SnapMagnetIllus,
  Track1TIllus,
  Track2TIllus,
  Track4TIllus,
  TrackLaaIllus,
} from './TrackEditorIllustrations';

const TOOLS: Array<{
  id: TrackEditorTool;
  label: string;
  short: string;
  icon: typeof Spline;
}> = [
  { id: 'reshape', label: 'Kurva Rel', short: 'Kurva', icon: Spline },
  { id: 'build_track', label: 'Bangun Rel', short: 'Bangun Rel', icon: Waypoints },
  { id: 'split_junction', label: 'Percabangan', short: 'Cabang', icon: GitBranch },
  { id: 'add_station', label: 'Stasiun & Depo', short: 'Stasiun', icon: Building2 },
  { id: 'signal', label: 'Sinyal Blok', short: 'Sinyal', icon: TrafficCone },
  { id: 'move_station', label: 'Geser Stasiun', short: 'Geser', icon: Move },
  { id: 'emplasemen', label: 'VDU Stasiun', short: 'VDU Stasiun', icon: LayoutGrid },
];

const SERVICE_ITEMS: Array<{ id: TrainServiceCategory; short: string; label: string }> = [
  { id: 'intercity', short: 'KAJJ', label: 'KA Jarak Jauh' },
  { id: 'commuter', short: 'KRL', label: 'KRL Commuter' },
  { id: 'freight', short: 'BRG', label: 'KA Barang' },
];

const CS_BUILD_MODES: Array<{
  id: TrackBuildMode;
  keyNum: string;
  label: string;
  renderIllus: () => React.ReactNode;
}> = [
  { id: 'straight', keyNum: '1', label: 'Lurus', renderIllus: () => <CsStraightIllus size={26} /> },
  { id: 'curve', keyNum: '2', label: 'Lengkung', renderIllus: () => <CsCurveIllus size={26} /> },
  { id: 'freeform', keyNum: '3', label: 'Bebas', renderIllus: () => <CsFreeformIllus size={26} /> },
  { id: 'upgrade', keyNum: '4', label: 'Upgrade', renderIllus: () => <CsUpgradeIllus size={26} /> },
  { id: 'bulldoze', keyNum: '5', label: 'Hapus', renderIllus: () => <CsBulldozeIllus size={26} /> },
];

export function TrackEditorPanel() {
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [infoPopoverOpen, setInfoPopoverOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const game = useGameStore((s) => s.game);
  const ed = useGameStore((s) => s.trackEditor);
  const timeSpeedMultiplier = useGameStore((s) => s.timeSpeedMultiplier);
  const setTimeSpeedMultiplier = useGameStore((s) => s.setTimeSpeedMultiplier);
  const toggleTrackEditor = useGameStore((s) => s.toggleTrackEditor);
  const setTrackEditorTool = useGameStore((s) => s.setTrackEditorTool);
  const updateSegmentOverride = useGameStore((s) => s.updateSegmentOverride);
  const resetSegmentToDefault = useGameStore((s) => s.resetSegmentToDefault);
  const deleteCustomSegment = useGameStore((s) => s.deleteCustomSegment);
  const setAddStationPreset = useGameStore((s) => s.setAddStationPreset);
  const updateDraftBuildOptions = useGameStore((s) => s.updateDraftBuildOptions);
  const setTrackBuildMode = useGameStore((s) => s.setTrackBuildMode);
  const toggleTrackBuildSnap = useGameStore((s) => s.toggleTrackBuildSnap);
  const popDraftTrackWaypoint = useGameStore((s) => s.popDraftTrackWaypoint);
  const cancelDraftTrack = useGameStore((s) => s.cancelDraftTrack);
  const undoTrackEdit = useGameStore((s) => s.undoTrackEdit);
  const redoTrackEdit = useGameStore((s) => s.redoTrackEdit);
  const importMapOverridesJson = useGameStore((s) => s.importMapOverridesJson);
  const resetAllMapOverrides = useGameStore((s) => s.resetAllMapOverrides);
  const restoreMapOverridesBackup = useGameStore((s) => s.restoreMapOverridesBackup);
  const saveMapOverridesToRepo = useGameStore((s) => s.saveMapOverridesToRepo);
  const setSelectedWaypointIndex = useGameStore((s) => s.setSelectedWaypointIndex);
  const setSelectedEditorSignalId = useGameStore((s) => s.setSelectedEditorSignalId);
  const updateStationEmplasemenOverride = useGameStore((s) => s.updateStationEmplasemenOverride);
  const setEmplasemenCanvasMode = useGameStore((s) => s.setEmplasemenCanvasMode);
  const setWeselDraft = useGameStore((s) => s.setWeselDraft);
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const pushToast = useGameStore((s) => s.pushToast);

  // Global Track Editor keyboard shortcuts
  useEffect(() => {
    if (!ed.active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoTrackEdit();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        redoTrackEdit();
        return;
      }
      if (ed.vduOpen) return;

      if (ed.tool === 'build_track' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '1') {
          e.preventDefault();
          setTrackBuildMode('straight');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setTrackBuildMode('curve');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          setTrackBuildMode('freeform');
          return;
        }
        if (e.key === '4') {
          e.preventDefault();
          setTrackBuildMode('upgrade');
          return;
        }
        if (e.key === '5') {
          e.preventDefault();
          setTrackBuildMode('bulldoze');
          return;
        }
      }
      if (e.key === 'Escape') {
        if (infoPopoverOpen) {
          e.preventDefault();
          setInfoPopoverOpen(false);
          return;
        }
        if (ed.weselDraft) {
          e.preventDefault();
          setWeselDraft(null);
          return;
        }
        if (ed.tool === 'emplasemen' && ed.emplasemenCanvasMode !== 'select') {
          e.preventDefault();
          setEmplasemenCanvasMode('select');
          return;
        }
        if (ed.draftBuild) {
          e.preventDefault();
          cancelDraftTrack();
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const curGame = useGameStore.getState().game;
        if (!curGame) return;

        if (ed.tool === 'emplasemen' && ed.selectedStationId && ed.selectedEmplasemenItem) {
          const item = ed.selectedEmplasemenItem;
          e.preventDefault();
          if (item.kind === 'ramp') {
            updateStationEmplasemenOverride(
              ed.selectedStationId,
              (prev) => ({
                ...prev,
                upperDeck: { ...(prev.upperDeck ?? {}), gambirGroundRamp: false },
              }),
              true
            );
            setSelectedEmplasemenItem(null);
            return;
          }
          const ctx = resolveEmplasemenDeckContext(curGame, ed.selectedStationId, item.deck);
          if (!ctx) return;
          updateStationEmplasemenOverride(
            ed.selectedStationId,
            (prev) => {
              const next = { ...prev };
              const applyDel = (bucket: {
                tracks: typeof ctx.trackSpecs;
                platforms: typeof ctx.platformSpecs;
                wesels: typeof ctx.weselSpecs;
                signals: typeof ctx.customSignals;
              }) => {
                if (item.kind === 'wesel') bucket.wesels.splice(item.index, 1);
                else if (item.kind === 'platform') bucket.platforms.splice(item.index, 1);
                else if (item.kind === 'signal') bucket.signals.splice(item.index, 1);
                else if (item.kind === 'track' && bucket.tracks.length > 1) {
                  const rem = bucket.tracks[item.index];
                  bucket.tracks.splice(item.index, 1);
                  if (rem) {
                    bucket.wesels = bucket.wesels.filter(
                      (w) =>
                        Math.abs(w.fromSlot - rem.slotIndex) > 0.04 &&
                        Math.abs(w.toSlot - rem.slotIndex) > 0.04
                    );
                  }
                }
              };
              if (item.deck === 'upper') {
                const u = { ...(next.upperDeck ?? {}) };
                const bucket = {
                  tracks: (u.tracks ?? ctx.trackSpecs).map((t) => ({ ...t })),
                  platforms: (u.platforms ?? ctx.platformSpecs).map((p) => ({
                    ...p,
                    servesTracks: [...p.servesTracks],
                  })),
                  wesels: (u.wesels ?? ctx.weselSpecs).map((w) => ({ ...w })),
                  signals: (u.signals ?? ctx.customSignals).map((s) => ({ ...s })),
                };
                applyDel(bucket);
                next.upperDeck = { ...u, ...bucket };
              } else {
                const bucket = {
                  tracks: (next.tracks ?? ctx.trackSpecs).map((t) => ({ ...t })),
                  platforms: (next.platforms ?? ctx.platformSpecs).map((p) => ({
                    ...p,
                    servesTracks: [...p.servesTracks],
                  })),
                  wesels: (next.wesels ?? ctx.weselSpecs).map((w) => ({ ...w })),
                  signals: (next.signals ?? ctx.customSignals).map((s) => ({ ...s })),
                };
                applyDel(bucket);
                next.tracks = bucket.tracks;
                next.platforms = bucket.platforms;
                next.wesels = bucket.wesels;
                next.signals = bucket.signals;
              }
              return next;
            },
            true
          );
          setSelectedEmplasemenItem(null);
          return;
        }

        if (!ed.selectedSegmentId) return;
        const seg = curGame.segments[ed.selectedSegmentId];
        if (!seg) return;
        if (ed.selectedWaypointIndex !== null && seg.waypoints[ed.selectedWaypointIndex]) {
          e.preventDefault();
          const nextWps = seg.waypoints.filter((_, idx) => idx !== ed.selectedWaypointIndex);
          updateSegmentOverride(seg.id, { waypoints: nextWps, preserveWaypoints: true }, true);
          setSelectedWaypointIndex(null);
        } else if (ed.selectedSignalId && seg.customBlockSignals) {
          e.preventDefault();
          const nextSigs = seg.customBlockSignals.filter((s) => s.id !== ed.selectedSignalId);
          updateSegmentOverride(seg.id, { customBlockSignals: nextSigs }, true);
          setSelectedEditorSignalId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    ed.active,
    ed.tool,
    ed.vduOpen,
    ed.draftBuild,
    ed.weselDraft,
    ed.emplasemenCanvasMode,
    ed.selectedStationId,
    ed.selectedEmplasemenItem,
    ed.selectedSegmentId,
    ed.selectedWaypointIndex,
    ed.selectedSignalId,
    infoPopoverOpen,
    undoTrackEdit,
    redoTrackEdit,
    setTrackBuildMode,
    cancelDraftTrack,
    setWeselDraft,
    setEmplasemenCanvasMode,
    setSelectedEmplasemenItem,
    updateSegmentOverride,
    updateStationEmplasemenOverride,
    setSelectedWaypointIndex,
    setSelectedEditorSignalId,
  ]);

  if (!ed.active || !game) return null;

  const activeToolMeta = TOOLS.find((t) => t.id === ed.tool) ?? TOOLS[0];
  const selSeg = ed.selectedSegmentId ? game.segments[ed.selectedSegmentId] : null;
  const selSt = ed.selectedStationId ? game.stations[ed.selectedStationId] : null;

  const isDrawingMode =
    ed.buildMode === 'straight' || ed.buildMode === 'curve' || ed.buildMode === 'freeform';
  const showTrackSpecRow = ed.buildMode !== 'bulldoze';

  // Determine whether right inspector has meaningful contextual content (no empty welcome box!)
  const hasBuildPolicyPanel =
    ed.tool === 'build_track' && !selSt && !selSeg && ed.buildMode !== 'bulldoze';
  const hasAddStationPanel = ed.tool === 'add_station' && !selSt;
  const shouldShowInspector =
    !ed.vduOpen && Boolean(selSt || selSeg || hasBuildPolicyPanel || hasAddStationPanel);

  const handleExportJson = () => {
    const bundle = getActiveMapOverrides();
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mapOverrides.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'JSON Diunduh', message: 'mapOverrides.json siap digunakan.', tone: 'success' });
  };

  const handleCopyTsSnippet = async () => {
    const snippet = exportMapOverridesAsTypeScriptSnippet(getActiveMapOverrides());
    try {
      await navigator.clipboard.writeText(snippet);
      pushToast({ title: 'Snippet Tersalin', tone: 'success' });
    } catch {
      pushToast({ title: 'Gagal Menyalin', message: 'Gunakan tombol Export JSON.', tone: 'warning' });
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importMapOverridesJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const effectiveSegPolicy: SegmentAccessPolicy = selSeg?.accessPolicy ?? {
    allowedServices: [...ALL_TRAIN_SERVICE_CATEGORIES],
    allowedDirection: 'both',
  };

  const toggleSegService = (cat: TrainServiceCategory) => {
    if (!selSeg) return;
    const set = new Set(effectiveSegPolicy.allowedServices);
    if (set.has(cat)) set.delete(cat);
    else set.add(cat);
    const nextList = ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => set.has(c));
    updateSegmentOverride(
      selSeg.id,
      {
        accessPolicy: {
          allowedServices: nextList.length > 0 ? nextList : [cat],
          allowedDirection: effectiveSegPolicy.allowedDirection ?? 'both',
        },
      },
      true
    );
  };

  const addSpeedZone = () => {
    if (!selSeg) return;
    const zones = selSeg.customSpeedZones ?? [];
    const nextZone: CustomSpeedZoneSpec = {
      id: `TASPAT_${Date.now() % 10000}`,
      startFrac: 0.35,
      endFrac: 0.65,
      limitKmh: Math.max(30, Math.min(60, selSeg.maxSpeedKmh - 20)),
      label: `TASPAT ${zones.length + 1}`,
    };
    updateSegmentOverride(selSeg.id, { customSpeedZones: [...zones, nextZone] }, true);
  };

  const addBlockSignal = () => {
    if (!selSeg) return;
    const sigs = selSeg.customBlockSignals ?? [];
    const frac = Number(((sigs.length + 1) / (sigs.length + 2)).toFixed(2));
    const nextSig: CustomBlockSignalSpec = {
      id: `SIG_${selSeg.id}_${Date.now() % 10000}`,
      progress01: Math.max(0.1, Math.min(0.9, frac)),
      label: `S${sigs.length + 1}`,
    };
    updateSegmentOverride(selSeg.id, { customBlockSignals: [...sigs, nextSig] }, true);
  };

  const insertMidWaypoint = () => {
    if (!selSeg) return;
    const a = game.stations[selSeg.fromId];
    const b = game.stations[selSeg.toId];
    if (!a || !b) return;
    const pts: Array<[number, number]> = [[a.lat, a.lng], ...selSeg.waypoints, [b.lat, b.lng]];
    const midIdx = Math.floor((pts.length - 1) / 2);
    const lat = Number(((pts[midIdx][0] + pts[midIdx + 1][0]) * 0.5).toFixed(5));
    const lng = Number(((pts[midIdx][1] + pts[midIdx + 1][1]) * 0.5).toFixed(5));
    const nextWps = [...selSeg.waypoints];
    nextWps.splice(midIdx, 0, [lat, lng]);
    updateSegmentOverride(selSeg.id, { waypoints: nextWps, preserveWaypoints: true }, true);
  };

  const trackCountMode = selSeg
    ? selSeg.isDoubleDoubleTrack
      ? 4
      : selSeg.isDoubleTrack
        ? 2
        : 1
    : 2;

  const maxBendDeg = selSeg ? computeSegmentMaxBendAngleDeg(game, selSeg) : 0;
  const blockCount = selSeg ? getSegmentBlockCount(selSeg) : 1;

  return (
    <div className="track-editor-root" role="region" aria-label="Editor Rel dan Peta">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      {/* TOP KAI OCEAN BLUE TOOLBAR */}
      <div className="te-toolbar">
        <div className="te-brand">
          <span className="te-brand-dot" />
          <span className="te-brand-title">TRACK EDITOR</span>
        </div>

        <div className="te-tool-strip" role="tablist" aria-label="Alat Editor">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const active = ed.tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`te-tool-btn ${active ? 'active' : ''}`}
                onClick={() => setTrackEditorTool(t.id)}
                title={t.label}
              >
                <Icon size={14} />
                <span>{t.short}</span>
              </button>
            );
          })}
        </div>

        <div className="te-actions-strip">
          <button
            type="button"
            className="te-icon-btn"
            disabled={ed.undoStack.length === 0}
            title="Undo (Ctrl+Z)"
            onClick={() => undoTrackEdit()}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="te-icon-btn"
            disabled={ed.redoStack.length === 0}
            title="Redo (Ctrl+Y)"
            onClick={() => redoTrackEdit()}
          >
            <Redo2 size={14} />
          </button>

          <span className="te-sep" />

          <button
            type="button"
            className={`te-icon-btn ${timeSpeedMultiplier > 0 ? 'is-running' : ''}`}
            title={timeSpeedMultiplier > 0 ? 'Jeda Simulasi' : 'Jalankan Simulasi'}
            onClick={() => setTimeSpeedMultiplier(timeSpeedMultiplier > 0 ? 0 : 1)}
          >
            {timeSpeedMultiplier > 0 ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            type="button"
            className={`te-icon-btn ${infoPopoverOpen ? 'is-active' : ''}`}
            title="Panduan Editor"
            onClick={() => setInfoPopoverOpen((v) => !v)}
          >
            <Info size={14} />
          </button>

          <button
            type="button"
            className={`te-save-btn ${ed.devWritable ? 'is-dev' : ''}`}
            disabled={ed.savingToRepo}
            onClick={() => void saveMapOverridesToRepo()}
          >
            <Save size={13} />
            <span>{ed.savingToRepo ? 'Menyimpan' : ed.devWritable ? 'Simpan Repo' : 'Simpan'}</span>
          </button>

          <button type="button" className="te-icon-btn" title="Export JSON" onClick={handleExportJson}>
            <Download size={14} />
          </button>
          <button
            type="button"
            className="te-icon-btn"
            title="Import JSON"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
          </button>
          <button
            type="button"
            className="te-icon-btn"
            title="Salin TypeScript Snippet"
            onClick={() => void handleCopyTsSnippet()}
          >
            <Copy size={14} />
          </button>
          {ed.backupUpdatedAt && (
            <button
              type="button"
              className="te-icon-btn is-backup"
              title="Pulihkan Backup Terakhir"
              onClick={() => restoreMapOverridesBackup()}
            >
              <History size={14} />
            </button>
          )}
          <button
            type="button"
            className="te-icon-btn danger"
            title="Reset Semua Perubahan"
            onClick={() => setConfirmResetOpen(true)}
          >
            <RotateCcw size={14} />
          </button>

          <span className="te-sep" />

          <button
            type="button"
            className="te-close-btn"
            onClick={() => toggleTrackEditor(false)}
          >
            <X size={14} />
            <span>Selesai</span>
          </button>
        </div>
      </div>

      {/* ON-DEMAND INFO GUIDE POPOVER (design.md: no permanent wordy hint walls!) */}
      {infoPopoverOpen && !ed.vduOpen && (
        <div className="te-info-popover">
          <div className="te-info-head">
            <strong>Panduan Track Editor</strong>
            <button type="button" className="te-tiny-btn" onClick={() => setInfoPopoverOpen(false)}>
              <X size={12} />
            </button>
          </div>
          <ul>
            <li><b>Bangun Rel (1–5)</b>: klik ujung rel, stasiun, atau lahan kosong lalu atur panjang &amp; sudut mengikuti kursor. Klik kanan melepas tarikan.</li>
            <li><b>Kurva</b>: klik rel lalu seret titik oranye, klik (+) untuk tambah titik, klik kanan titik untuk hapus.</li>
            <li><b>VDU Stasiun</b>: klik stasiun untuk membuka layar penuh Meja VDU (jalur, peron, wesel, sinyal, depo, dan policy).</li>
            <li><b>Simpan</b>: perubahan otomatis masuk draft browser + backup terakhir. <b>Ctrl+Z</b> Undo, <b>Ctrl+Y</b> Redo.</li>
          </ul>
        </div>
      )}

      {/* CITIES: SKYLINES ILLUSTRATED FLOATING BUILD DOCK (ONLY IN BUILD_TRACK!) */}
      {ed.tool === 'build_track' && !ed.vduOpen && (
        <div
          className="te-cs-dock"
          role="toolbar"
          aria-label="Toolbar Bangun Rel Cities Skylines"
        >
          {/* Row 1: Illustrated Build Modes + Strictly Relevant Snap Toggles */}
          <div className="te-cs-row">
            <div className="te-cs-group">
              {CS_BUILD_MODES.map((m) => {
                const active = ed.buildMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`te-illus-tile ${active ? (m.id === 'bulldoze' ? 'is-danger' : 'is-active') : ''}`}
                    onClick={() => setTrackBuildMode(m.id)}
                  >
                    <span className="te-hotkey-tag mono">{m.keyNum}</span>
                    {m.renderIllus()}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {isDrawingMode && (
              <>
                <span className="te-hud-divider" />
                <div className="te-cs-group">
                  <button
                    type="button"
                    className={`te-snap-tile ${ed.buildSnapping.snapAngle ? 'is-on' : ''}`}
                    title="Snap Sudut (0°, 90°, 15°)"
                    onClick={() => toggleTrackBuildSnap('snapAngle')}
                  >
                    <SnapAngleIllus size={18} />
                    <span>Sudut</span>
                  </button>
                  <button
                    type="button"
                    className={`te-snap-tile ${ed.buildSnapping.snapLength ? 'is-on' : ''}`}
                    title="Snap Panjang Modular 0.5 km"
                    onClick={() => toggleTrackBuildSnap('snapLength')}
                  >
                    <SnapLengthIllus size={18} />
                    <span>0.5 km</span>
                  </button>
                  <button
                    type="button"
                    className={`te-snap-tile ${ed.buildSnapping.snapGeometry ? 'is-on' : ''}`}
                    title="Magnet Ujung Rel & Stasiun"
                    onClick={() => toggleTrackBuildSnap('snapGeometry')}
                  >
                    <SnapMagnetIllus size={18} />
                    <span>Magnet</span>
                  </button>
                  <button
                    type="button"
                    className={`te-snap-tile ${ed.buildSnapping.snapGuidelines ? 'is-on' : ''}`}
                    title="Garis Bantu Arah"
                    onClick={() => toggleTrackBuildSnap('snapGuidelines')}
                  >
                    <SnapGuideIllus size={18} />
                    <span>Panduan</span>
                  </button>
                  <button
                    type="button"
                    className={`te-snap-tile ${ed.buildSnapping.autoChain ? 'is-on' : ''}`}
                    title="Sambung Terus dari Titik Akhir"
                    onClick={() => toggleTrackBuildSnap('autoChain')}
                  >
                    <SnapChainIllus size={18} />
                    <span>Lanjut</span>
                  </button>
                </div>
              </>
            )}

            {ed.draftBuild && (
              <>
                <span className="te-hud-divider" />
                <div className="te-cs-group">
                  <button
                    type="button"
                    className="te-snap-tile"
                    onClick={() => popDraftTrackWaypoint()}
                  >
                    <RotateCcw size={13} />
                    <span>Mundur</span>
                  </button>
                  <button
                    type="button"
                    className="te-snap-tile is-danger"
                    onClick={() => cancelDraftTrack()}
                  >
                    <X size={13} />
                    <span>Lepas</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Row 2: Visual Track Specifications (Hidden in Bulldoze so ZERO irrelevant options show!) */}
          {showTrackSpecRow && (
            <div className="te-cs-row is-sub">
              <div className="te-cs-group">
                <button
                  type="button"
                  className={`te-spec-tile ${!ed.buildDefaults.isDoubleTrack && !ed.buildDefaults.isDoubleDoubleTrack ? 'is-active' : ''}`}
                  onClick={() =>
                    updateDraftBuildOptions({ isDoubleTrack: false, isDoubleDoubleTrack: false })
                  }
                >
                  <Track1TIllus size={30} />
                  <span>1T Single</span>
                </button>
                <button
                  type="button"
                  className={`te-spec-tile ${ed.buildDefaults.isDoubleTrack && !ed.buildDefaults.isDoubleDoubleTrack ? 'is-active' : ''}`}
                  onClick={() =>
                    updateDraftBuildOptions({ isDoubleTrack: true, isDoubleDoubleTrack: false })
                  }
                >
                  <Track2TIllus size={30} />
                  <span>2T Double</span>
                </button>
                <button
                  type="button"
                  className={`te-spec-tile ${ed.buildDefaults.isDoubleDoubleTrack ? 'is-active' : ''}`}
                  onClick={() =>
                    updateDraftBuildOptions({ isDoubleTrack: true, isDoubleDoubleTrack: true })
                  }
                >
                  <Track4TIllus size={30} />
                  <span>4T DDT</span>
                </button>
              </div>

              <span className="te-hud-divider" />

              <div className="te-cs-group">
                <button
                  type="button"
                  className={`te-spec-tile ${ed.buildDefaults.isElectrified ? 'is-orange' : ''}`}
                  onClick={() =>
                    updateDraftBuildOptions({ isElectrified: !ed.buildDefaults.isElectrified })
                  }
                >
                  <TrackLaaIllus size={24} />
                  <span>LAA KRL</span>
                </button>
                <button
                  type="button"
                  className={`te-spec-tile ${ed.buildDefaults.grade === 'flat' ? 'is-active' : ''}`}
                  onClick={() => updateDraftBuildOptions({ grade: 'flat' })}
                >
                  <GradeFlatIllus size={24} />
                  <span>Datar</span>
                </button>
                <button
                  type="button"
                  className={`te-spec-tile ${ed.buildDefaults.grade === 'mountain' ? 'is-orange' : ''}`}
                  onClick={() => updateDraftBuildOptions({ grade: 'mountain' })}
                >
                  <GradeMountainIllus size={24} />
                  <span>Gunung</span>
                </button>
              </div>

              <span className="te-hud-divider" />

              <div className="te-cs-group">
                <span className="te-hud-tag mono">VMAX</span>
                {[80, 100, 120, 160].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    className={`te-chip mono ${ed.buildDefaults.maxSpeedKmh === spd ? 'active' : ''}`}
                    onClick={() => updateDraftBuildOptions({ maxSpeedKmh: spd })}
                  >
                    {spd}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* COMPACT VDU RE-OPEN PILL (ONLY when emplasemen tool active & VDU temporarily closed) */}
      {ed.tool === 'emplasemen' && selSt && !ed.vduOpen && (
        <div className="te-vdu-reopen-pill">
          <span className="te-code-square mono">{selSt.code}</span>
          <strong>{selSt.name}</strong>
          <button
            type="button"
            className="te-btn-primary"
            style={{ flex: 'none', padding: '5px 12px' }}
            onClick={() => openStationVdu(selSt.id)}
          >
            <Maximize2 size={12} /> Buka Meja VDU
          </button>
        </div>
      )}

      {/* CONTEXTUAL RIGHT INSPECTOR (Shown ONLY when meaningful entity or preset exists!) */}
      {shouldShowInspector && (
        <aside className={`te-inspector ${inspectorCollapsed ? 'is-collapsed' : ''}`}>
          <div className="te-inspector-head">
            <span className="te-inspector-title">
              {selSt
                ? `Stasiun · ${selSt.code}`
                : selSeg
                  ? `Petak · ${game.stations[selSeg.fromId]?.code ?? selSeg.fromId} – ${game.stations[selSeg.toId]?.code ?? selSeg.toId}`
                  : ed.tool === 'build_track'
                    ? 'Policy Jalur Baru'
                    : 'Buat Baru'}
            </span>
            <button
              type="button"
              className="te-tiny-btn"
              title={inspectorCollapsed ? 'Buka' : 'Ciutkan'}
              onClick={() => setInspectorCollapsed((v) => !v)}
            >
              <ChevronRight
                size={13}
                style={{
                  transform: inspectorCollapsed ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 160ms ease',
                }}
              />
            </button>
          </div>

          {!inspectorCollapsed && (
            <div className="te-inspector-scroll">
              {/* 1. BUILD TRACK POLICY ONLY (ZERO duplicate track-type/speed sliders!) */}
              {hasBuildPolicyPanel && (
                <div className="te-section-stack">
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        <Shield size={13} /> Layer 1 · Akses Jalur Baru
                      </span>
                    </div>
                    <div className="te-card-body">
                      <div className="te-preset-row">
                        <button
                          type="button"
                          className={`te-chip ${!ed.buildDefaults.accessPolicy ? 'active' : ''}`}
                          onClick={() => updateDraftBuildOptions({ accessPolicy: undefined })}
                        >
                          Semua KA
                        </button>
                        <button
                          type="button"
                          className={`te-chip ${
                            ed.buildDefaults.accessPolicy?.allowedServices.length === 1 &&
                            ed.buildDefaults.accessPolicy.allowedServices[0] === 'commuter'
                              ? 'active'
                              : ''
                          }`}
                          onClick={() =>
                            updateDraftBuildOptions({
                              accessPolicy: {
                                allowedServices: ['commuter'],
                                allowedDirection: 'both',
                              },
                              isElectrified: true,
                            })
                          }
                        >
                          Khusus KRL
                        </button>
                        <button
                          type="button"
                          className={`te-chip ${
                            ed.buildDefaults.accessPolicy?.allowedServices.length === 1 &&
                            ed.buildDefaults.accessPolicy.allowedServices[0] === 'freight'
                              ? 'active'
                              : ''
                          }`}
                          onClick={() =>
                            updateDraftBuildOptions({
                              accessPolicy: {
                                allowedServices: ['freight'],
                                allowedDirection: 'both',
                              },
                            })
                          }
                        >
                          Khusus Barang
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. ADD STATION OR DEPOT PRESET */}
              {hasAddStationPanel && (
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">
                      <Building2 size={13} />{' '}
                      {ed.addStationPreset.mode === 'depot' ? 'Depo Mandiri' : 'Stasiun Baru'}
                    </span>
                  </div>
                  <div className="te-card-body">
                    <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button
                        type="button"
                        className={ed.addStationPreset.mode === 'station' ? 'active' : ''}
                        onClick={() => setAddStationPreset({ mode: 'station' })}
                      >
                        Stasiun
                      </button>
                      <button
                        type="button"
                        className={ed.addStationPreset.mode === 'depot' ? 'active' : ''}
                        onClick={() => setAddStationPreset({ mode: 'depot', hasDepot: true })}
                      >
                        Depo Mandiri
                      </button>
                    </div>

                    <div className="te-field-grid">
                      <label className="te-field">
                        <span>Nama</span>
                        <input
                          type="text"
                          placeholder={
                            ed.addStationPreset.mode === 'depot' ? 'Depo Baru' : 'Stasiun Baru'
                          }
                          value={ed.addStationPreset.name}
                          onChange={(e) => setAddStationPreset({ name: e.target.value })}
                        />
                      </label>
                      <label className="te-field">
                        <span>Kode</span>
                        <input
                          type="text"
                          maxLength={5}
                          placeholder="AUTO"
                          value={ed.addStationPreset.code}
                          onChange={(e) =>
                            setAddStationPreset({ code: e.target.value.toUpperCase() })
                          }
                        />
                      </label>
                    </div>

                    {ed.addStationPreset.mode === 'depot' ? (
                      <>
                        <div className="te-field">
                          <span>Tipe Depo</span>
                          <div className="te-seg-control">
                            {(
                              [
                                ['mixed', 'Campuran'],
                                ['krl', 'KRL'],
                                ['intercity', 'KAJJ'],
                              ] as const
                            ).map(([dt, lbl]) => (
                              <button
                                key={dt}
                                type="button"
                                className={ed.addStationPreset.depotType === dt ? 'active' : ''}
                                onClick={() => setAddStationPreset({ depotType: dt })}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="te-field">
                          <span>Jalur Stabling</span>
                          <div className="te-stepper">
                            <button
                              type="button"
                              disabled={ed.addStationPreset.depotSidingCount <= 1}
                              onClick={() =>
                                setAddStationPreset({
                                  depotSidingCount: Math.max(
                                    1,
                                    ed.addStationPreset.depotSidingCount - 1
                                  ),
                                })
                              }
                            >
                              −
                            </button>
                            <span className="mono">D1–D{ed.addStationPreset.depotSidingCount}</span>
                            <button
                              type="button"
                              disabled={ed.addStationPreset.depotSidingCount >= 8}
                              onClick={() =>
                                setAddStationPreset({
                                  depotSidingCount: Math.min(
                                    8,
                                    ed.addStationPreset.depotSidingCount + 1
                                  ),
                                })
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="te-check-row">
                          <label>
                            <input
                              type="checkbox"
                              checked={ed.addStationPreset.depotHasShed}
                              onChange={(e) =>
                                setAddStationPreset({ depotHasShed: e.target.checked })
                              }
                            />
                            <span>Hanggar Depo</span>
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={ed.addStationPreset.depotAutoConnect}
                              onChange={(e) =>
                                setAddStationPreset({ depotAutoConnect: e.target.checked })
                              }
                            />
                            <span>Sambung Rel Otomatis</span>
                          </label>
                          {ed.addStationPreset.depotAutoConnect && (
                            <label>
                              <input
                                type="checkbox"
                                checked={ed.addStationPreset.depotDoubleTrackLead}
                                onChange={(e) =>
                                  setAddStationPreset({ depotDoubleTrackLead: e.target.checked })
                                }
                              />
                              <span>Akses Double Track</span>
                            </label>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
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
                                className={
                                  ed.addStationPreset.stationClass === cls ? 'active' : ''
                                }
                                onClick={() => setAddStationPreset({ stationClass: cls })}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                        <label className="te-field">
                          <span>Peron ({ed.addStationPreset.platformCount})</span>
                          <input
                            type="range"
                            min={2}
                            max={10}
                            step={1}
                            value={ed.addStationPreset.platformCount}
                            onChange={(e) =>
                              setAddStationPreset({ platformCount: Number(e.target.value) })
                            }
                          />
                        </label>
                        <div className="te-check-row">
                          <label>
                            <input
                              type="checkbox"
                              checked={ed.addStationPreset.hasDepot}
                              onChange={(e) => setAddStationPreset({ hasDepot: e.target.checked })}
                            />
                            <span>Fasilitas Depo</span>
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={ed.addStationPreset.krlOnly}
                              onChange={(e) => setAddStationPreset({ krlOnly: e.target.checked })}
                            />
                            <span>Khusus KRL</span>
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* 3. STATION SUMMARY & VDU LAUNCHER */}
              {selSt && <EmplasemenLayoutEditor stationId={selSt.id} />}

              {/* 4. SEGMENT INSPECTOR */}
              {selSeg && !selSt && (
                <div className="te-section-stack">
                  <div className="te-entity-header">
                    <div>
                      <div className="te-entity-title">{selSeg.name}</div>
                      <div className="te-metric-row">
                        <span className="te-metric-chip mono">{selSeg.distanceKm} km</span>
                        <span className="te-metric-chip mono">{blockCount} Blok</span>
                        <span className="te-metric-chip mono">{selSeg.maxSpeedKmh} kmj</span>
                      </div>
                    </div>
                  </div>

                  {/* LAYER 1 POLICY */}
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        <Shield size={13} /> Layer 1 · Policy Jalur
                      </span>
                    </div>
                    <div className="te-card-body">
                      <div className="te-preset-row">
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() => updateSegmentOverride(selSeg.id, { accessPolicy: null }, true)}
                        >
                          Semua KA
                        </button>
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              {
                                accessPolicy: {
                                  allowedServices: ['commuter'],
                                  allowedDirection: effectiveSegPolicy.allowedDirection ?? 'both',
                                },
                              },
                              true
                            )
                          }
                        >
                          Khusus KRL
                        </button>
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              {
                                accessPolicy: {
                                  allowedServices: ['intercity', 'freight'],
                                  allowedDirection: effectiveSegPolicy.allowedDirection ?? 'both',
                                },
                              },
                              true
                            )
                          }
                        >
                          Tanpa KRL
                        </button>
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              {
                                accessPolicy: {
                                  allowedServices: ['freight'],
                                  allowedDirection: effectiveSegPolicy.allowedDirection ?? 'both',
                                },
                              },
                              true
                            )
                          }
                        >
                          Barang
                        </button>
                      </div>

                      <div className="te-pill-wrap">
                        {SERVICE_ITEMS.map((svc) => {
                          const allowed = effectiveSegPolicy.allowedServices.includes(svc.id);
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              className={`te-track-pill ${allowed ? 'is-pref' : 'is-forb'}`}
                              onClick={() => toggleSegService(svc.id)}
                            >
                              {allowed ? <Check size={10} /> : <X size={10} />}
                              <span>{svc.short}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="te-seg-control">
                        {(
                          [
                            ['both', '2 Arah'],
                            ['AB', `${game.stations[selSeg.fromId]?.code ?? 'A'} → ${game.stations[selSeg.toId]?.code ?? 'B'}`],
                            ['BA', `${game.stations[selSeg.toId]?.code ?? 'B'} → ${game.stations[selSeg.fromId]?.code ?? 'A'}`],
                          ] as const
                        ).map(([dir, lbl]) => (
                          <button
                            key={dir}
                            type="button"
                            className={(effectiveSegPolicy.allowedDirection ?? 'both') === dir ? 'active' : ''}
                            onClick={() =>
                              updateSegmentOverride(
                                selSeg.id,
                                {
                                  accessPolicy: {
                                    allowedServices: [...effectiveSegPolicy.allowedServices],
                                    allowedDirection: dir,
                                  },
                                },
                                true
                              )
                            }
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* TRACK SPEC WITH ILLUSTRATIONS */}
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">Infrastruktur Rel</span>
                    </div>
                    <div className="te-card-body">
                      <div className="te-illus-grid-3">
                        <button
                          type="button"
                          className={`te-illus-card ${trackCountMode === 1 ? 'is-active' : ''}`}
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              { isDoubleTrack: false, isDoubleDoubleTrack: false },
                              true
                            )
                          }
                        >
                          <Track1TIllus size={30} />
                          <span>1T Single</span>
                        </button>
                        <button
                          type="button"
                          className={`te-illus-card ${trackCountMode === 2 ? 'is-active' : ''}`}
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              { isDoubleTrack: true, isDoubleDoubleTrack: false },
                              true
                            )
                          }
                        >
                          <Track2TIllus size={30} />
                          <span>2T Double</span>
                        </button>
                        <button
                          type="button"
                          className={`te-illus-card ${trackCountMode === 4 ? 'is-active' : ''}`}
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              { isDoubleTrack: true, isDoubleDoubleTrack: true },
                              true
                            )
                          }
                        >
                          <Track4TIllus size={30} />
                          <span>4T DDT</span>
                        </button>
                      </div>

                      <div className="te-illus-grid-3">
                        <button
                          type="button"
                          className={`te-illus-card ${selSeg.isElectrified ? 'is-orange' : ''}`}
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              { isElectrified: !selSeg.isElectrified },
                              true
                            )
                          }
                        >
                          <TrackLaaIllus size={24} />
                          <span>LAA KRL</span>
                        </button>
                        <button
                          type="button"
                          className={`te-illus-card ${selSeg.grade === 'flat' ? 'is-active' : ''}`}
                          onClick={() => updateSegmentOverride(selSeg.id, { grade: 'flat' }, true)}
                        >
                          <GradeFlatIllus size={24} />
                          <span>Datar</span>
                        </button>
                        <button
                          type="button"
                          className={`te-illus-card ${selSeg.grade === 'mountain' ? 'is-orange' : ''}`}
                          onClick={() =>
                            updateSegmentOverride(selSeg.id, { grade: 'mountain' }, true)
                          }
                        >
                          <GradeMountainIllus size={24} />
                          <span>Gunung</span>
                        </button>
                      </div>

                      <div className="te-check-row">
                        <label>
                          <input
                            type="checkbox"
                            checked={selSeg.unlocked}
                            onChange={(e) =>
                              updateSegmentOverride(selSeg.id, { unlocked: e.target.checked }, true)
                            }
                          />
                          <span>Jalur Aktif</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* CURVE TENSION & WAYPOINTS */}
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">Kurva &amp; Titik Lengkung</span>
                      <span className="te-metric-chip mono">{maxBendDeg}°</span>
                    </div>
                    <div className="te-card-body">
                      <label className="te-field">
                        <span>Tension ({Math.round((selSeg.curveTension ?? 0.5) * 100)}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={selSeg.curveTension ?? 0.5}
                          onChange={(e) =>
                            updateSegmentOverride(
                              selSeg.id,
                              { curveTension: Number(e.target.value), preserveWaypoints: true },
                              false
                            )
                          }
                        />
                      </label>
                      <div className="te-action-row">
                        <button type="button" className="te-btn-ghost" onClick={insertMidWaypoint}>
                          <Plus size={12} /> Titik ({selSeg.waypoints.length})
                        </button>
                        <button
                          type="button"
                          className="te-btn-ghost"
                          disabled={selSeg.waypoints.length === 0}
                          onClick={() =>
                            updateSegmentOverride(
                              selSeg.id,
                              { waypoints: [], preserveWaypoints: true },
                              true
                            )
                          }
                        >
                          Luruskan
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* THROAT ANCHORS */}
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">Mulut Masuk Stasiun</span>
                    </div>
                    <div className="te-card-body">
                      {(['from', 'to'] as const).map((ep) => {
                        const anc = getSegmentEndpointThroatAnchor(game, selSeg, ep);
                        const stObj = game.stations[ep === 'from' ? selSeg.fromId : selSeg.toId];
                        if (!anc || !stObj) return null;
                        const customVal =
                          getActiveMapOverrides().stationLayouts[stObj.id]?.throatAcrossBySegId?.[
                            selSeg.id
                          ];
                        const activeAcross = customVal ?? anc.across;
                        const sortedLanes = [...anc.layout.lanes].sort((a, b) => a.across - b.across);
                        const pairOptions: Array<{ label: string; across: number }> = [];
                        for (let i = 0; i < sortedLanes.length; i += 2) {
                          const a = sortedLanes[i];
                          const b = sortedLanes[i + 1];
                          if (b) {
                            pairOptions.push({
                              label: `${a.roman}–${b.roman}`,
                              across: Number(((a.across + b.across) * 0.5).toFixed(3)),
                            });
                          } else {
                            pairOptions.push({
                              label: a.roman,
                              across: Number(a.across.toFixed(3)),
                            });
                          }
                        }
                        const setThroat = (val: number | null, pushUndo = true) => {
                          updateStationEmplasemenOverride(
                            stObj.id,
                            (draft) => {
                              const nextMap = { ...(draft.throatAcrossBySegId ?? {}) };
                              if (val === null) delete nextMap[selSeg.id];
                              else nextMap[selSeg.id] = Number(val.toFixed(3));
                              return { ...draft, throatAcrossBySegId: nextMap };
                            },
                            pushUndo
                          );
                        };
                        return (
                          <div key={ep} className="te-item-card">
                            <div className="te-item-top">
                              <span className="te-code-square is-sm mono">{stObj.code}</span>
                              <span className="te-metric-chip mono">
                                {activeAcross >= 0 ? '+' : ''}
                                {activeAcross.toFixed(2)}
                              </span>
                              {customVal !== undefined && (
                                <button
                                  type="button"
                                  className="te-mini-btn"
                                  onClick={() => setThroat(null, true)}
                                >
                                  Auto
                                </button>
                              )}
                            </div>
                            {pairOptions.length > 1 && (
                              <div className="te-pill-wrap">
                                {pairOptions.map((opt) => (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    className={`te-track-pill ${Math.abs(activeAcross - opt.across) < 0.08 ? 'is-pref' : ''}`}
                                    onClick={() => setThroat(opt.across, true)}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            )}
                            <input
                              type="range"
                              min={-anc.maxHalfWidth}
                              max={anc.maxHalfWidth}
                              step={0.09}
                              value={Math.max(-anc.maxHalfWidth, Math.min(anc.maxHalfWidth, activeAcross))}
                              onChange={(e) => setThroat(Number(e.target.value), false)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SPEED & TASPAT */}
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        <Gauge size={13} /> Kecepatan &amp; TASPAT
                      </span>
                      <button type="button" className="te-mini-btn" onClick={addSpeedZone}>
                        <Plus size={11} /> TASPAT
                      </button>
                    </div>
                    <div className="te-card-body">
                      <label className="te-field">
                        <span>Vmax ({selSeg.maxSpeedKmh})</span>
                        <input
                          type="range"
                          min={30}
                          max={160}
                          step={5}
                          value={selSeg.maxSpeedKmh}
                          onChange={(e) =>
                            updateSegmentOverride(
                              selSeg.id,
                              { maxSpeedKmh: Number(e.target.value) },
                              false
                            )
                          }
                        />
                      </label>
                      <label className="te-field">
                        <span>
                          Lengkung:{' '}
                          {selSeg.curveSpeedLimitKmh ? `${selSeg.curveSpeedLimitKmh}` : 'Auto'}
                        </span>
                        <div className="te-inline-slider">
                          <input
                            type="range"
                            min={25}
                            max={120}
                            step={5}
                            value={selSeg.curveSpeedLimitKmh ?? 80}
                            onChange={(e) =>
                              updateSegmentOverride(
                                selSeg.id,
                                { curveSpeedLimitKmh: Number(e.target.value) },
                                false
                              )
                            }
                          />
                          {selSeg.curveSpeedLimitKmh !== undefined && (
                            <button
                              type="button"
                              className="te-mini-btn"
                              onClick={() =>
                                updateSegmentOverride(selSeg.id, { curveSpeedLimitKmh: null }, true)
                              }
                            >
                              Auto
                            </button>
                          )}
                        </div>
                      </label>

                      {(selSeg.customSpeedZones ?? []).map((z, idx) => (
                        <div key={z.id} className="te-item-card">
                          <div className="te-item-top">
                            <span className="te-metric-chip is-orange mono">{z.limitKmh}</span>
                            <span className="te-mini-label mono">
                              {Math.round(z.startFrac * 100)}% – {Math.round(z.endFrac * 100)}%
                            </span>
                            <button
                              type="button"
                              className="te-tiny-btn danger"
                              onClick={() =>
                                updateSegmentOverride(
                                  selSeg.id,
                                  {
                                    customSpeedZones: (selSeg.customSpeedZones ?? []).filter(
                                      (x) => x.id !== z.id
                                    ),
                                  },
                                  true
                                )
                              }
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                          <div className="te-field-grid">
                            <label className="te-field">
                              <span>Mulai</span>
                              <input
                                type="range"
                                min={0.05}
                                max={Math.max(0.1, z.endFrac - 0.05)}
                                step={0.05}
                                value={z.startFrac}
                                onChange={(e) => {
                                  const next = [...(selSeg.customSpeedZones ?? [])];
                                  next[idx] = { ...z, startFrac: Number(e.target.value) };
                                  updateSegmentOverride(selSeg.id, { customSpeedZones: next }, false);
                                }}
                              />
                            </label>
                            <label className="te-field">
                              <span>Akhir</span>
                              <input
                                type="range"
                                min={Math.min(0.95, z.startFrac + 0.05)}
                                max={0.95}
                                step={0.05}
                                value={z.endFrac}
                                onChange={(e) => {
                                  const next = [...(selSeg.customSpeedZones ?? [])];
                                  next[idx] = { ...z, endFrac: Number(e.target.value) };
                                  updateSegmentOverride(selSeg.id, { customSpeedZones: next }, false);
                                }}
                              />
                            </label>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={120}
                            step={5}
                            value={z.limitKmh}
                            onChange={(e) => {
                              const next = [...(selSeg.customSpeedZones ?? [])];
                              next[idx] = { ...z, limitKmh: Number(e.target.value) };
                              updateSegmentOverride(selSeg.id, { customSpeedZones: next }, false);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* BLOCK SIGNALS */}
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        <TrafficCone size={13} /> Sinyal Blok ABS
                      </span>
                      <button type="button" className="te-mini-btn" onClick={addBlockSignal}>
                        <Plus size={11} /> Sinyal
                      </button>
                    </div>
                    <div className="te-card-body">
                      {(selSeg.customBlockSignals ?? []).length === 0 ? (
                        <div className="te-empty-hint mono">Blok otomatis · {blockCount} blok</div>
                      ) : (
                        (selSeg.customBlockSignals ?? []).map((sig, idx) => (
                          <div key={sig.id} className="te-item-card">
                            <div className="te-item-top">
                              <input
                                type="text"
                                className="te-short-input"
                                value={sig.label ?? `S${idx + 1}`}
                                onChange={(e) => {
                                  const next = [...(selSeg.customBlockSignals ?? [])];
                                  next[idx] = { ...sig, label: e.target.value };
                                  updateSegmentOverride(
                                    selSeg.id,
                                    { customBlockSignals: next },
                                    false
                                  );
                                }}
                              />
                              <span className="te-metric-chip mono">
                                {Math.round(sig.progress01 * 100)}%
                              </span>
                              <button
                                type="button"
                                className="te-tiny-btn danger"
                                onClick={() =>
                                  updateSegmentOverride(
                                    selSeg.id,
                                    {
                                      customBlockSignals: (selSeg.customBlockSignals ?? []).filter(
                                        (s) => s.id !== sig.id
                                      ),
                                    },
                                    true
                                  )
                                }
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                            <input
                              type="range"
                              min={0.08}
                              max={0.92}
                              step={0.01}
                              value={sig.progress01}
                              onChange={(e) => {
                                const next = [...(selSeg.customBlockSignals ?? [])];
                                next[idx] = { ...sig, progress01: Number(e.target.value) };
                                updateSegmentOverride(
                                  selSeg.id,
                                  { customBlockSignals: next },
                                  false
                                );
                              }}
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="te-action-row">
                    <button
                      type="button"
                      className="te-btn-ghost"
                      onClick={() => resetSegmentToDefault(selSeg.id)}
                    >
                      <RotateCcw size={12} /> Reset
                    </button>
                    <button
                      type="button"
                      className="te-btn-danger"
                      onClick={() => deleteCustomSegment(selSeg.id)}
                    >
                      <Trash2 size={12} /> Hapus
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      )}

      {/* COMPACT NON-WORDY TELEMETRY FOOTER (design.md compliant!) */}
      {!ed.vduOpen && (
        <div className="te-status-strip">
          <span className="te-status-pill is-blue">{activeToolMeta.label}</span>
          {ed.tool === 'build_track' && (
            <span className="te-status-pill is-orange">
              {CS_BUILD_MODES.find((m) => m.id === ed.buildMode)?.label}
            </span>
          )}
          {ed.draftBuild && (
            <span className="te-status-pill mono">
              {ed.draftBuild.curvePivotGeo ? 'Lengkung 2' : 'Aktif'}
            </span>
          )}
          <span className="te-status-spacer" />
          <span className="te-status-pill mono">Undo {ed.undoStack.length}</span>
          {ed.lastSavedAt && (
            <span className="te-status-pill is-green mono">
              Tersimpan {new Date(ed.lastSavedAt).toLocaleTimeString('id-ID')}
            </span>
          )}
        </div>
      )}

      {/* FULLSCREEN MEJA VDU STATION EDITOR */}
      {ed.vduOpen && selSt && <StationVduEditor stationId={selSt.id} />}

      {/* RESET ALL CONFIRMATION MODAL */}
      {confirmResetOpen && (() => {
        const cur = getActiveMapOverrides();
        const customStCount = Object.keys(cur.newStations).length;
        const customSegCount = Object.keys(cur.newSegments).length;
        const layoutCount = Object.keys(cur.stationLayouts).length;
        const editedCount = Object.keys(cur.stations).length + Object.keys(cur.segments).length;
        return (
          <div
            className="te-confirm-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Reset"
            onClick={() => setConfirmResetOpen(false)}
          >
            <div className="te-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <div className="te-confirm-title">Reset Semua Perubahan Peta?</div>
              <div className="te-confirm-metrics">
                <span className="te-metric-chip mono">{customStCount} Stasiun Baru</span>
                <span className="te-metric-chip mono">{customSegCount} Jalur Baru</span>
                <span className="te-metric-chip mono">{layoutCount} Emplasemen</span>
                <span className="te-metric-chip mono">{editedCount} Ubahan</span>
              </div>
              <div className="te-confirm-note">
                Backup otomatis tersimpan sebelum reset (tombol jam di toolbar atau Ctrl+Z).
              </div>
              <div className="te-action-row">
                <button
                  type="button"
                  className="te-btn-ghost"
                  onClick={() => setConfirmResetOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="te-btn-danger"
                  onClick={() => {
                    setConfirmResetOpen(false);
                    resetAllMapOverrides();
                  }}
                >
                  <RotateCcw size={12} /> Reset Semua
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
