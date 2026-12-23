import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronRight,
  Copy,
  Download,
  Gauge,
  GitBranch,
  HardDriveDownload,
  LayoutGrid,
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
import { computeSegmentMaxBendAngleDeg } from '../game/trackEditorOverlay';
import { getSegmentEndpointThroatAnchor } from '../game/stationEmplasemen2D';
import { useGameStore, type TrackEditorTool } from '../store/useGameStore';
import { EmplasemenLayoutEditor } from './EmplasemenLayoutEditor';

const TOOLS: Array<{
  id: TrackEditorTool;
  label: string;
  short: string;
  hint: string;
  icon: typeof Spline;
}> = [
  {
    id: 'reshape',
    label: 'Ubah Kurva',
    short: 'Kurva',
    hint: 'Klik rel untuk memilih → seret titik oranye, klik (+) untuk tambah titik, klik kanan titik untuk hapus.',
    icon: Spline,
  },
  {
    id: 'build_track',
    label: 'Bangun / Sambung Rel',
    short: 'Bangun Rel',
    hint: 'Klik stasiun ATAU titik tengah rel untuk mulai → klik lahan untuk lengkungan → klik stasiun/rel tujuan untuk menyambung (belokan jalur). Klik kanan = mundur.',
    icon: Waypoints,
  },
  {
    id: 'split_junction',
    label: 'Pasang Percabangan',
    short: 'Cabang',
    hint: 'Klik titik mana saja di sepanjang rel untuk menyisipkan simpul wesel percabangan tanpa memutus rute aktif.',
    icon: GitBranch,
  },
  {
    id: 'add_station',
    label: 'Stasiun & Depo Baru',
    short: 'Stasiun',
    hint: 'Klik di atas rel untuk menyisipkan stasiun baru di lintasan, atau klik lahan kosong untuk membuat stasiun/depo baru.',
    icon: Building2,
  },
  {
    id: 'signal',
    label: 'Lampu Persinyalan',
    short: 'Sinyal',
    hint: 'Klik di sepanjang rel untuk memasang lampu sinyal blok ABS baru, atau seret sinyal hijau untuk geser posisi. Klik kanan = hapus.',
    icon: TrafficCone,
  },
  {
    id: 'move_station',
    label: 'Geser Stasiun',
    short: 'Geser',
    hint: 'Klik & seret stasiun atau simpul wesel ke posisi koordinat peta yang baru.',
    icon: Move,
  },
  {
    id: 'emplasemen',
    label: 'Emplasemen & Policy',
    short: 'Emplasemen',
    hint: 'Klik stasiun untuk mengatur track emplasemen, posisi/ukuran peron, Depo, wesel, policy berhenti, dan prioritas jalur KA.',
    icon: LayoutGrid,
  },
];

const SERVICE_ITEMS: Array<{ id: TrainServiceCategory; short: string; label: string }> = [
  { id: 'intercity', short: 'KAJJ', label: 'KA Jarak Jauh' },
  { id: 'commuter', short: 'KRL', label: 'KRL Commuter' },
  { id: 'freight', short: 'BRG', label: 'KA Barang' },
];

export function TrackEditorPanel() {
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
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
  const popDraftTrackWaypoint = useGameStore((s) => s.popDraftTrackWaypoint);
  const cancelDraftTrack = useGameStore((s) => s.cancelDraftTrack);
  const undoTrackEdit = useGameStore((s) => s.undoTrackEdit);
  const redoTrackEdit = useGameStore((s) => s.redoTrackEdit);
  const importMapOverridesJson = useGameStore((s) => s.importMapOverridesJson);
  const resetAllMapOverrides = useGameStore((s) => s.resetAllMapOverrides);
  const saveMapOverridesToRepo = useGameStore((s) => s.saveMapOverridesToRepo);
  const setSelectedWaypointIndex = useGameStore((s) => s.setSelectedWaypointIndex);
  const setSelectedEditorSignalId = useGameStore((s) => s.setSelectedEditorSignalId);
  const updateStationEmplasemenOverride = useGameStore((s) => s.updateStationEmplasemenOverride);
  const pushToast = useGameStore((s) => s.pushToast);

  // Global Track Editor keyboard shortcuts (Ctrl+Z, Ctrl+Y, Esc, Delete)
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
      if (e.key === 'Escape') {
        if (ed.draftBuild) {
          e.preventDefault();
          cancelDraftTrack();
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const curGame = useGameStore.getState().game;
        if (!curGame || !ed.selectedSegmentId) return;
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
    ed.draftBuild,
    ed.selectedSegmentId,
    ed.selectedWaypointIndex,
    ed.selectedSignalId,
    undoTrackEdit,
    redoTrackEdit,
    cancelDraftTrack,
    updateSegmentOverride,
    setSelectedWaypointIndex,
    setSelectedEditorSignalId,
  ]);

  if (!ed.active || !game) return null;

  const activeToolMeta = TOOLS.find((t) => t.id === ed.tool) ?? TOOLS[0];
  const selSeg = ed.selectedSegmentId ? game.segments[ed.selectedSegmentId] : null;
  const selSt = ed.selectedStationId ? game.stations[ed.selectedStationId] : null;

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
    pushToast({
      title: 'JSON Override Diunduh',
      message: 'Simpan ke src/sim/mapOverrides.json untuk menerapkannya permanen.',
      tone: 'success',
    });
  };

  const handleCopyTsSnippet = async () => {
    const snippet = exportMapOverridesAsTypeScriptSnippet(getActiveMapOverrides());
    try {
      await navigator.clipboard.writeText(snippet);
      pushToast({
        title: 'Snippet Tersalin ke Clipboard',
        message: 'Siap ditempelkan untuk dokumentasi atau patching manual.',
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Gagal Menyalin Otomatis',
        message: 'Gunakan tombol Export JSON sebagai alternatif.',
        tone: 'warning',
      });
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

  // Segment policy helpers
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
    const frac = Number((((sigs.length + 1) / (sigs.length + 2))).toFixed(2));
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
      {/* Hidden JSON import input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      {/* TOP SIMCITY FLOATING TOOLBAR */}
      <div className="te-toolbar">
        <div className="te-brand">
          <span className="te-brand-dot" />
          <span className="te-brand-title">TRACK EDITOR</span>
        </div>

        <div className="te-tool-strip" role="toolbar" aria-label="Alat Editor Rel">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const active = ed.tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`te-tool-btn ${active ? 'active' : ''}`}
                title={`${t.label} — ${t.hint}`}
                onClick={() => setTrackEditorTool(t.id)}
              >
                <Icon size={14} />
                <span>{t.short}</span>
              </button>
            );
          })}
        </div>

        <div className="te-toolbar-actions">
          <button
            type="button"
            className="te-icon-btn"
            disabled={ed.undoStack.length === 0}
            title="Urungkan (Ctrl+Z)"
            onClick={undoTrackEdit}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="te-icon-btn"
            disabled={ed.redoStack.length === 0}
            title="Ulangi (Ctrl+Y)"
            onClick={redoTrackEdit}
          >
            <Redo2 size={14} />
          </button>

          <span className="te-sep" />

          <button
            type="button"
            className={`te-icon-btn ${timeSpeedMultiplier > 0 ? 'is-running' : ''}`}
            title={
              timeSpeedMultiplier > 0
                ? 'Jeda Simulasi saat mengedit'
                : 'Jalankan Simulasi (1×) untuk uji coba rel'
            }
            onClick={() => setTimeSpeedMultiplier(timeSpeedMultiplier > 0 ? 0 : 1)}
          >
            {timeSpeedMultiplier > 0 ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            type="button"
            className={`te-save-btn ${ed.devWritable ? 'is-dev' : ''}`}
            disabled={ed.savingToRepo}
            title={
              ed.devWritable
                ? 'Simpan permanen langsung ke src/sim/mapOverrides.json di repository'
                : 'Simpan permanen (memerlukan Vite Dev Server) — Draft browser selalu tersimpan otomatis'
            }
            onClick={() => void saveMapOverridesToRepo()}
          >
            <Save size={13} />
            <span>
              {ed.savingToRepo
                ? 'Menyimpan...'
                : ed.devWritable
                  ? 'Simpan ke Repo'
                  : 'Simpan Permanen'}
            </span>
          </button>

          <button
            type="button"
            className="te-icon-btn"
            title="Export JSON (mapOverrides.json)"
            onClick={handleExportJson}
          >
            <Download size={14} />
          </button>
          <button
            type="button"
            className="te-icon-btn"
            title="Import JSON Override"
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
          <button
            type="button"
            className="te-icon-btn danger"
            title="Reset Semua Perubahan Peta ke Default"
            onClick={resetAllMapOverrides}
          >
            <RotateCcw size={14} />
          </button>

          <span className="te-sep" />

          <button
            type="button"
            className="te-close-btn"
            title="Tutup Track Editor"
            onClick={() => toggleTrackEditor(false)}
          >
            <X size={14} />
            <span>Selesai</span>
          </button>
        </div>
      </div>

      {/* CONTEXTUAL RIGHT INSPECTOR */}
      <aside className={`te-inspector ${inspectorCollapsed ? 'is-collapsed' : ''}`}>
        <div className="te-inspector-head">
          <span className="te-inspector-title">
            {selSt
              ? `Stasiun / Emplasemen: ${selSt.code}`
              : selSeg
                ? `Petak Jalur: ${game.stations[selSeg.fromId]?.code ?? selSeg.fromId} – ${game.stations[selSeg.toId]?.code ?? selSeg.toId}`
                : activeToolMeta.label}
          </span>
          <button
            type="button"
            className="te-tiny-btn"
            title={inspectorCollapsed ? 'Buka Inspector' : 'Ciutkan Inspector'}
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
            {/* 1. BUILD TRACK / CONNECT TRACK PRESET & ACTIVE DRAFT */}
            {ed.tool === 'build_track' && !selSt && !selSeg && (
              <div className="te-section-stack">
                {ed.draftBuild && (
                  <div className="te-card is-accent">
                    <div className="te-card-head">
                      <span className="te-card-title">Sedang Menarik Jalur...</span>
                    </div>
                    <div className="te-card-body">
                      <div className="te-hint">
                        Mulai:{' '}
                        <b>
                          {ed.draftBuild.fromStationId
                            ? game.stations[ed.draftBuild.fromStationId]?.name
                            : `Cabang di Rel (${Math.round((ed.draftBuild.fromSplit?.progress01 ?? 0.5) * 100)}%)`}
                        </b>
                        <br />
                        Titik kurva: <b>{ed.draftBuild.waypoints.length}</b>. Klik stasiun tujuan
                        atau klik rel lain untuk menyambung belokan jalur!
                      </div>
                      <div className="te-action-row">
                        <button
                          type="button"
                          className="te-btn-ghost"
                          onClick={popDraftTrackWaypoint}
                        >
                          Mundur 1 Titik
                        </button>
                        <button type="button" className="te-btn-danger" onClick={cancelDraftTrack}>
                          Batal (Esc)
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">Konfigurasi Jalur Baru</span>
                  </div>
                  <div className="te-card-body">
                    <div className="te-seg-control">
                      <button
                        type="button"
                        className={
                          !ed.buildDefaults.isDoubleTrack && !ed.buildDefaults.isDoubleDoubleTrack
                            ? 'active'
                            : ''
                        }
                        onClick={() =>
                          updateDraftBuildOptions({
                            isDoubleTrack: false,
                            isDoubleDoubleTrack: false,
                          })
                        }
                      >
                        1 Single
                      </button>
                      <button
                        type="button"
                        className={
                          ed.buildDefaults.isDoubleTrack && !ed.buildDefaults.isDoubleDoubleTrack
                            ? 'active'
                            : ''
                        }
                        onClick={() =>
                          updateDraftBuildOptions({
                            isDoubleTrack: true,
                            isDoubleDoubleTrack: false,
                          })
                        }
                      >
                        2 Double
                      </button>
                      <button
                        type="button"
                        className={ed.buildDefaults.isDoubleDoubleTrack ? 'active' : ''}
                        onClick={() =>
                          updateDraftBuildOptions({
                            isDoubleTrack: true,
                            isDoubleDoubleTrack: true,
                          })
                        }
                      >
                        4 DDT
                      </button>
                    </div>

                    <div className="te-check-row">
                      <label>
                        <input
                          type="checkbox"
                          checked={ed.buildDefaults.isElectrified}
                          onChange={(e) =>
                            updateDraftBuildOptions({ isElectrified: e.target.checked })
                          }
                        />
                        <span>Elektrifikasi LAA (KRL)</span>
                      </label>
                    </div>

                    <label className="te-field">
                      <span>Batas Kecepatan ({ed.buildDefaults.maxSpeedKmh} km/h)</span>
                      <input
                        type="range"
                        min={40}
                        max={160}
                        step={5}
                        value={ed.buildDefaults.maxSpeedKmh}
                        onChange={(e) =>
                          updateDraftBuildOptions({ maxSpeedKmh: Number(e.target.value) })
                        }
                      />
                    </label>

                    <label className="te-field">
                      <span>
                        Besar Lengkungan ({Math.round(ed.buildDefaults.curveTension * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={ed.buildDefaults.curveTension}
                        onChange={(e) =>
                          updateDraftBuildOptions({ curveTension: Number(e.target.value) })
                        }
                      />
                    </label>

                    <label className="te-field">
                      <span>Profil Medan</span>
                      <select
                        value={ed.buildDefaults.grade}
                        onChange={(e) =>
                          updateDraftBuildOptions({
                            grade: e.target.value as 'flat' | 'mountain',
                          })
                        }
                      >
                        <option value="flat">Datar (Flat)</option>
                        <option value="mountain">Pegunungan / Tanjakan</option>
                      </select>
                    </label>

                    <div className="te-mini-heading">Policy Akses Jalur Baru</div>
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
                      <button
                        type="button"
                        className={`te-chip ${
                          !ed.buildDefaults.isDoubleTrack && ed.buildDefaults.maxSpeedKmh <= 55
                            ? 'active'
                            : ''
                        }`}
                        onClick={() =>
                          updateDraftBuildOptions({
                            isDoubleTrack: false,
                            isDoubleDoubleTrack: false,
                            isElectrified: true,
                            maxSpeedKmh: 50,
                            grade: 'flat',
                            curveTension: 0.45,
                            accessPolicy: undefined,
                          })
                        }
                      >
                        Jalur Akses Depo
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. ADD STATION / DEPO PRESET */}
            {ed.tool === 'add_station' && !selSt && (
              <div className="te-card">
                <div className="te-card-head">
                  <span className="te-card-title">
                    {ed.addStationPreset.mode === 'depot'
                      ? 'Buat Depo Mandiri Baru'
                      : 'Preset Stasiun / Depo Baru'}
                  </span>
                </div>
                <div className="te-card-body">
                  <div className="te-seg-control">
                    <button
                      type="button"
                      className={ed.addStationPreset.mode === 'station' ? 'active' : ''}
                      onClick={() => setAddStationPreset({ mode: 'station' })}
                    >
                      Stasiun Penumpang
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
                      <span>Nama (Opsional)</span>
                      <input
                        type="text"
                        placeholder={
                          ed.addStationPreset.mode === 'depot'
                            ? 'Depo Cipinang...'
                            : 'Stasiun Baru...'
                        }
                        value={ed.addStationPreset.name}
                        onChange={(e) => setAddStationPreset({ name: e.target.value })}
                      />
                    </label>
                    <label className="te-field">
                      <span>Kode (3-5 huruf)</span>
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
                      <div className="te-field-grid">
                        <label className="te-field">
                          <span>Tipe Depo</span>
                          <select
                            value={ed.addStationPreset.depotType}
                            onChange={(e) =>
                              setAddStationPreset({
                                depotType: e.target.value as 'intercity' | 'krl' | 'mixed',
                              })
                            }
                          >
                            <option value="mixed">Campuran (KAJJ + KRL)</option>
                            <option value="krl">Depo Khusus KRL (LAA)</option>
                            <option value="intercity">Depo Lokomotif / KAJJ</option>
                          </select>
                        </label>
                        <label className="te-field">
                          <span>
                            Jalur Depo ({ed.addStationPreset.depotSidingCount}: D1–D
                            {ed.addStationPreset.depotSidingCount})
                          </span>
                          <input
                            type="range"
                            min={2}
                            max={6}
                            step={1}
                            value={ed.addStationPreset.depotSidingCount}
                            onChange={(e) =>
                              setAddStationPreset({ depotSidingCount: Number(e.target.value) })
                            }
                          />
                        </label>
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
                          <span>Bangunan Hanggar / Los Depo</span>
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={ed.addStationPreset.depotAutoConnect}
                            onChange={(e) =>
                              setAddStationPreset({ depotAutoConnect: e.target.checked })
                            }
                          />
                          <span>Otomatis Buat Jalur Akses ke Stasiun / Rel Terdekat</span>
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
                            <span>Jalur Akses Ganda (Double Track Lead)</span>
                          </label>
                        )}
                      </div>
                      <div className="te-hint">
                        Klik lokasi mana saja di peta untuk menempatkan Depo Mandiri. Jika opsi
                        sambung otomatis aktif, jalur akses + wesel percabangan langsung terbentuk!
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="te-field-grid">
                        <label className="te-field">
                          <span>Kelas</span>
                          <select
                            value={ed.addStationPreset.stationClass}
                            onChange={(e) =>
                              setAddStationPreset({
                                stationClass: e.target.value as 'besar' | 'menengah' | 'kecil',
                              })
                            }
                          >
                            <option value="kecil">Kecil / Halte</option>
                            <option value="menengah">Menengah</option>
                            <option value="besar">Besar / Hub</option>
                          </select>
                        </label>
                        <label className="te-field">
                          <span>Jumlah Peron ({ed.addStationPreset.platformCount})</span>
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
                      </div>
                      <div className="te-check-row">
                        <label>
                          <input
                            type="checkbox"
                            checked={ed.addStationPreset.hasDepot}
                            onChange={(e) => setAddStationPreset({ hasDepot: e.target.checked })}
                          />
                          <span>Sertakan Fasilitas Depo (D1–D2)</span>
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={ed.addStationPreset.krlOnly}
                            onChange={(e) => setAddStationPreset({ krlOnly: e.target.checked })}
                          />
                          <span>Halte Khusus KRL (KAJJ melintas LS)</span>
                        </label>
                      </div>
                      <div className="te-hint">
                        Klik di atas rel yang ada untuk menyisipkan stasiun di tengah petak, atau
                        klik di area kosong untuk membuat stasiun mandiri.
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* 3. STATION / DEPO / EMPLASEMEN INSPECTOR */}
            {selSt && <EmplasemenLayoutEditor stationId={selSt.id} />}

            {/* 4. SEGMENT INSPECTOR */}
            {selSeg && !selSt && (
              <div className="te-section-stack">
                <div className="te-entity-header">
                  <div>
                    <div className="te-entity-title">{selSeg.name}</div>
                    <div className="te-entity-sub mono">
                      {selSeg.id} · {selSeg.distanceKm} km · {blockCount} blok
                    </div>
                  </div>
                </div>

                {/* LAYER 1: SEGMENT ACCESS POLICY */}
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">
                      <Shield size={13} /> Layer 1: Policy Akses Jalur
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
                        Khusus Barang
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
                            {allowed ? '✓' : '✕'} {svc.label}
                          </button>
                        );
                      })}
                    </div>

                    <label className="te-field">
                      <span>Arah Operasi Jalur</span>
                      <select
                        value={effectiveSegPolicy.allowedDirection ?? 'both'}
                        onChange={(e) =>
                          updateSegmentOverride(
                            selSeg.id,
                            {
                              accessPolicy: {
                                allowedServices: [...effectiveSegPolicy.allowedServices],
                                allowedDirection: e.target.value as 'both' | 'AB' | 'BA',
                              },
                            },
                            true
                          )
                        }
                      >
                        <option value="both">Dua Arah (Bolak-balik)</option>
                        <option value="AB">
                          Searah: {game.stations[selSeg.fromId]?.code ?? selSeg.fromId} →{' '}
                          {game.stations[selSeg.toId]?.code ?? selSeg.toId}
                        </option>
                        <option value="BA">
                          Searah: {game.stations[selSeg.toId]?.code ?? selSeg.toId} →{' '}
                          {game.stations[selSeg.fromId]?.code ?? selSeg.fromId}
                        </option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* TRACK COUNT & ELECTRIFICATION */}
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">Jumlah Track & Infrastruktur</span>
                  </div>
                  <div className="te-card-body">
                    <div className="te-seg-control">
                      <button
                        type="button"
                        className={trackCountMode === 1 ? 'active' : ''}
                        onClick={() =>
                          updateSegmentOverride(
                            selSeg.id,
                            { isDoubleTrack: false, isDoubleDoubleTrack: false },
                            true
                          )
                        }
                      >
                        1 Single
                      </button>
                      <button
                        type="button"
                        className={trackCountMode === 2 ? 'active' : ''}
                        onClick={() =>
                          updateSegmentOverride(
                            selSeg.id,
                            { isDoubleTrack: true, isDoubleDoubleTrack: false },
                            true
                          )
                        }
                      >
                        2 Double
                      </button>
                      <button
                        type="button"
                        className={trackCountMode === 4 ? 'active' : ''}
                        onClick={() =>
                          updateSegmentOverride(
                            selSeg.id,
                            { isDoubleTrack: true, isDoubleDoubleTrack: true },
                            true
                          )
                        }
                      >
                        4 DDT
                      </button>
                    </div>

                    <div className="te-check-row">
                      <label>
                        <input
                          type="checkbox"
                          checked={selSeg.isElectrified}
                          onChange={(e) =>
                            updateSegmentOverride(
                              selSeg.id,
                              { isElectrified: e.target.checked },
                              true
                            )
                          }
                        />
                        <span>Elektrifikasi LAA (KRL)</span>
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={selSeg.unlocked}
                          onChange={(e) =>
                            updateSegmentOverride(selSeg.id, { unlocked: e.target.checked }, true)
                          }
                        />
                        <span>Jalur Aktif / Terbuka</span>
                      </label>
                    </div>

                    <label className="te-field">
                      <span>Profil Medan</span>
                      <select
                        value={selSeg.grade}
                        onChange={(e) =>
                          updateSegmentOverride(
                            selSeg.id,
                            { grade: e.target.value as 'flat' | 'mountain' },
                            true
                          )
                        }
                      >
                        <option value="flat">Datar (Flat)</option>
                        <option value="mountain">Pegunungan / Tanjakan</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* CURVE SIZE & WAYPOINTS */}
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">Besar Lengkungan & Titik Kurva</span>
                    <span className="te-badge-code">{maxBendDeg}°</span>
                  </div>
                  <div className="te-card-body">
                    <label className="te-field">
                      <span>
                        Tension Lengkungan ({Math.round((selSeg.curveTension ?? 0.5) * 100)}%)
                      </span>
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
                    <div className="te-hint">
                      Titik lengkung aktif: <b>{selSeg.waypoints.length}</b> · 0% = tajam/lurus,
                      50% = standar, 100% = lengkung lebar.
                    </div>
                    <div className="te-action-row">
                      <button type="button" className="te-btn-ghost" onClick={insertMidWaypoint}>
                        <Plus size={12} /> Titik Tengah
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
                        Luruskan Rel
                      </button>
                    </div>
                  </div>
                </div>

                {/* PER-PLATFORM THROAT ANCHOR PICKER (BOTH ENDPOINTS) */}
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">Arah Masuk Peron / Jalur Stasiun</span>
                  </div>
                  <div className="te-card-body">
                    <div className="te-hint">
                      Pilih jalur peron di stasiun asal/tujuan, atau seret langsung berlian cyan{' '}
                      <b>PERON</b> di mulut stasiun pada peta agar arah datang kereta lurus sempurna!
                    </div>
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
                            <span className="te-mini-label">
                              {ep === 'from' ? 'Ujung A' : 'Ujung B'}: <b>{stObj.code}</b>
                            </span>
                            <span className="te-badge-code">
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
                              {pairOptions.map((opt) => {
                                const isActive = Math.abs(activeAcross - opt.across) < 0.08;
                                return (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    className={`te-track-pill ${isActive ? 'is-pref' : ''}`}
                                    onClick={() => setThroat(opt.across, true)}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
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

                {/* SPEED LIMITS & TASPAT ZONES */}
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">
                      <Gauge size={13} /> Batas Kecepatan & TASPAT
                    </span>
                    <button type="button" className="te-mini-btn" onClick={addSpeedZone}>
                      + TASPAT
                    </button>
                  </div>
                  <div className="te-card-body">
                    <label className="te-field">
                      <span>Vmax Jalur ({selSeg.maxSpeedKmh} km/h)</span>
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
                        Batas Kecepatan Lengkung:{' '}
                        {selSeg.curveSpeedLimitKmh
                          ? `${selSeg.curveSpeedLimitKmh} km/h`
                          : 'Otomatis'}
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
                          <span className="te-badge-warn">{z.limitKmh} km/h</span>
                          <span className="te-mini-label">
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
                            <span>Mulai ({Math.round(z.startFrac * 100)}%)</span>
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
                            <span>Akhir ({Math.round(z.endFrac * 100)}%)</span>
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
                        <label className="te-field">
                          <span>Batas TASPAT ({z.limitKmh} km/h)</span>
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
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* BLOCK SIGNALS (ABS) */}
                <div className="te-card">
                  <div className="te-card-head">
                    <span className="te-card-title">
                      <TrafficCone size={13} /> Lampu Sinyal Blok ABS ({selSeg.customBlockSignals?.length ?? 0})
                    </span>
                    <button type="button" className="te-mini-btn" onClick={addBlockSignal}>
                      + Sinyal
                    </button>
                  </div>
                  <div className="te-card-body">
                    {(selSeg.customBlockSignals ?? []).length === 0 ? (
                      <div className="te-empty-hint">
                        Menggunakan pembagian blok otomatis ({blockCount} blok). Tambahkan sinyal
                        ABS untuk mengatur titik berhenti & jarak blok presisi!
                      </div>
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
                            <span className="te-badge-code">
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
                    <RotateCcw size={12} /> Reset Petak
                  </button>
                  <button
                    type="button"
                    className="te-btn-danger"
                    onClick={() => deleteCustomSegment(selSeg.id)}
                  >
                    <Trash2 size={12} /> Hapus Jalur
                  </button>
                </div>
              </div>
            )}

            {/* Empty-selection welcome card */}
            {!selSeg && !selSt && ed.tool !== 'build_track' && ed.tool !== 'add_station' && (
              <div className="te-card">
                <div className="te-card-head">
                  <span className="te-card-title">Panduan Cepat</span>
                </div>
                <div className="te-card-body">
                  <div className="te-hint">{activeToolMeta.hint}</div>
                  <div className="te-hint">
                    <HardDriveDownload size={12} style={{ verticalAlign: '-2px' }} /> Perubahan
                    otomatis tersimpan di Draft Browser. Klik <b>Simpan ke Repo</b> kapan saja untuk
                    menyimpan permanen ke <code>src/sim/mapOverrides.json</code>.
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* BOTTOM CONTEXTUAL HINT BAR */}
      <div className="te-hintbar">
        <span className="te-hintbar-badge">{activeToolMeta.label}</span>
        <span className="te-hintbar-text">{activeToolMeta.hint}</span>
        {ed.lastSavedAt && (
          <span className="te-hintbar-saved">
            Tersimpan: {new Date(ed.lastSavedAt).toLocaleTimeString('id-ID')}
          </span>
        )}
      </div>
    </div>
  );
}
