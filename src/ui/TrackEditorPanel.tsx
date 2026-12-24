import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Building2,
  ChevronRight,
  Compass,
  Copy,
  Crosshair,
  Download,
  Gauge,
  GitBranch,
  Grid3x3,
  HardDriveDownload,
  History,
  Layers,
  LayoutGrid,
  Link2,
  Magnet,
  Maximize2,
  Minus,
  MousePointerClick,
  Move,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Ruler,
  Save,
  Shield,
  Spline,
  TrafficCone,
  Trash2,
  Undo2,
  Upload,
  Waypoints,
  X,
  Zap,
} from 'lucide-react';
import { getSegmentBlockCount } from '../sim/blockSignaling';
import { getStationPlatformCount, isDoubleTrackStation } from '../sim/engine';
import { getStationFreightTerminal } from '../sim/freight';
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
import { resolveStationLayoutConfig } from '../game/stationLayoutConfig';
import {
  useGameStore,
  type EmplasemenCanvasMode,
  type EmplasemenWeselKindOption,
  type TrackBuildMode,
  type TrackEditorTool,
} from '../store/useGameStore';
import { EmplasemenLayoutEditor } from './EmplasemenLayoutEditor';
import { StationVduEditor } from './StationVduEditor';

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
    label: 'Bangun Rel (Cities: Skylines)',
    short: 'Bangun Rel',
    hint: 'Klik titik akhir rel/stasiun/lahan untuk mulai → gerakkan mouse untuk atur panjang & sudut → klik untuk memasang & menyambung terus. Mode: [1] Lurus [2] Lengkung [3] Bebas [4] Upgrade [5] Hapus.',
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
    label: 'Emplasemen & Policy (VDU)',
    short: 'Emplasemen',
    hint: 'Klik stasiun untuk membuka Meja VDU layar penuh — edit jalur, peron, wesel, sinyal, Depo, dan policy langsung di layar VDU.',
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
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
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
  const setActiveEmplasemenDeck = useGameStore((s) => s.setActiveEmplasemenDeck);
  const setEmplasemenCanvasMode = useGameStore((s) => s.setEmplasemenCanvasMode);
  const setEmplasemenShowGrid = useGameStore((s) => s.setEmplasemenShowGrid);
  const setEmplasemenToolOption = useGameStore((s) => s.setEmplasemenToolOption);
  const setWeselDraft = useGameStore((s) => s.setWeselDraft);
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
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
      // Fullscreen Station VDU handles Escape & Delete directly
      if (ed.vduOpen) return;
      // Cities: Skylines Track Build Mode hotkeys (1-5)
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

        // Delete selected on-canvas Emplasemen item (ramp / wesel / platform / track / signal)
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
            pushToast({
              title: 'Ramp GMR→LT.1 Dihapus',
              message: 'Tekan Ctrl+Z untuk membatalkan.',
              tone: 'info',
            });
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
    pushToast,
  ]);

  if (!ed.active || !game) return null;

  const activeToolMeta = TOOLS.find((t) => t.id === ed.tool) ?? TOOLS[0];
  const selSeg = ed.selectedSegmentId ? game.segments[ed.selectedSegmentId] : null;
  const selSt = ed.selectedStationId ? game.stations[ed.selectedStationId] : null;
  const selStResolved = selSt
    ? resolveStationLayoutConfig(
        selSt,
        isDoubleTrackStation(game, selSt.id),
        getStationPlatformCount(selSt),
        (getStationFreightTerminal(game, selSt.id)?.level ?? 0) as 0 | 1 | 2 | 3
      )
    : null;
  const liveHintText =
    ed.tool === 'emplasemen' && selSt
      ? ed.emplasemenCanvasMode === 'place_wesel'
        ? ed.weselDraft
          ? `Titik Asal (${ed.weselDraft.fromLabel}) terkunci → arahkan & snap ke jalur/ujung tujuan, klik untuk pasang wesel. Klik kanan / Esc = batal.`
          : 'Mode Pasang Wesel Snap: arahkan ke titik ujung/grid jalur di kanvas lalu klik untuk memilih Titik Asal.'
        : ed.emplasemenCanvasMode === 'place_track'
          ? 'Mode Tambah Jalur: arahkan kursor ke slot grid kosong di kanvas lalu klik untuk menempatkan rel baru (+ wesel otomatis).'
          : ed.emplasemenCanvasMode === 'place_platform'
            ? 'Mode Tambah Peron: arahkan ke slot grid antara jalur di kanvas lalu klik untuk memasang peron.'
            : ed.emplasemenCanvasMode === 'place_signal'
              ? 'Mode Pasang Sinyal: klik di titik rel emplasemen untuk memasang sinyal SK/SM/SL.'
              : 'Klik wesel, jalur, peron, sinyal, atau ramp langsung di kanvas untuk menggeser/mengedit. Klik kanan pada item = hapus cepat.'
      : ed.tool === 'build_track'
        ? ed.buildMode === 'upgrade'
          ? 'Mode UPGRADE [4]: Klik petak jalur manapun untuk langsung mengubah tipe rel (1T/2T/4T), LAA ⚡, dan batas kecepatan sesuai preset.'
          : ed.buildMode === 'bulldoze'
            ? 'Mode HAPUS [5]: Klik petak jalur atau simpul ujung rel untuk membongkar (Ctrl+Z untuk batalkan).'
            : ed.draftBuild
              ? ed.buildMode === 'curve'
                ? ed.draftBuild.curvePivotGeo
                  ? 'Mode LENGKUNG [2] (Tahap 2/2): Arahkan mouse untuk melengkungkan rel ke titik tujuan, lalu klik untuk memasang & lanjut. Klik kanan = ulang titik lengkung.'
                  : 'Mode LENGKUNG [2] (Tahap 1/2): Arahkan mouse untuk menetapkan arah & titik lengkung (P1), lalu klik. Klik kanan = selesai.'
                : ed.buildMode === 'freeform'
                  ? 'Mode BEBAS [3]: Rel melengkung halus otomatis mengikuti mouse dari titik akhir. Klik untuk memasang & lanjut terus. Klik kanan = selesai.'
                  : 'Mode LURUS [1]: Gerakkan mouse untuk mengatur panjang (km) & sudut (0°/90°/15°), klik untuk memasang & sambung terus. Klik kanan = selesai.'
              : 'Klik ujung rel, stasiun, tengah rel (cabang Y), atau lahan kosong untuk mulai menarik jalur. Hotkey: [1] Lurus · [2] Lengkung · [3] Bebas · [4] Upgrade · [5] Hapus.'
        : activeToolMeta.hint;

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
          {ed.backupUpdatedAt && (
            <button
              type="button"
              className="te-icon-btn is-backup"
              title={`Pulihkan Backup Terakhir (${new Date(ed.backupUpdatedAt).toLocaleString('id-ID')})`}
              onClick={() => restoreMapOverridesBackup()}
            >
              <History size={14} />
            </button>
          )}
          <button
            type="button"
            className="te-icon-btn danger"
            title="Reset Semua Perubahan Peta ke Default (memerlukan konfirmasi)"
            onClick={() => setConfirmResetOpen(true)}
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

      {/* FLOATING CITIES: SKYLINES TRACK BUILDER HUD */}
      {ed.tool === 'build_track' && !ed.vduOpen && (
        <div
          className="te-canvas-hud"
          role="toolbar"
          aria-label="Toolbar Bangun Rel Gaya Cities Skylines"
        >
          <div className="te-hud-row">
            {(
              [
                ['straight', '1 Lurus', Minus],
                ['curve', '2 Lengkung', Spline],
                ['freeform', '3 Bebas', Waypoints],
                ['upgrade', '4 Upgrade', ArrowUpCircle],
                ['bulldoze', '5 Hapus', Trash2],
              ] as Array<[TrackBuildMode, string, typeof Spline]>
            ).map(([mId, lbl, Icon]) => (
              <button
                key={mId}
                type="button"
                className={`te-hud-btn ${ed.buildMode === mId ? (mId === 'bulldoze' ? 'active is-danger' : 'active') : ''}`}
                onClick={() => setTrackBuildMode(mId)}
              >
                <Icon size={12} /> {lbl}
              </button>
            ))}

            <span className="te-hud-divider" />

            {/* Cities: Skylines Snap Toggles */}
            <button
              type="button"
              className={`te-hud-btn ${ed.buildSnapping.snapAngle ? 'is-on' : ''}`}
              title="Snap Sudut (0° Lurus, 90° Tegak Lurus, kelipatan 15°)"
              onClick={() => toggleTrackBuildSnap('snapAngle')}
            >
              <Compass size={12} /> Sudut
            </button>
            <button
              type="button"
              className={`te-hud-btn ${ed.buildSnapping.snapLength ? 'is-on' : ''}`}
              title="Snap Panjang Modular (kelipatan 0.5 km)"
              onClick={() => toggleTrackBuildSnap('snapLength')}
            >
              <Ruler size={12} /> 0.5km
            </button>
            <button
              type="button"
              className={`te-hud-btn ${ed.buildSnapping.snapGeometry ? 'is-on' : ''}`}
              title="Magnetik ke Ujung Rel, Stasiun, & Cabang Tengah Rel"
              onClick={() => toggleTrackBuildSnap('snapGeometry')}
            >
              <Magnet size={12} /> Magnet
            </button>
            <button
              type="button"
              className={`te-hud-btn ${ed.buildSnapping.autoChain ? 'is-on' : ''}`}
              title="Sambung Terus dari Titik Akhir Baru (Cities: Skylines)"
              onClick={() => toggleTrackBuildSnap('autoChain')}
            >
              <Link2 size={12} /> Lanjut
            </button>

            {ed.draftBuild && (
              <>
                <span className="te-hud-divider" />
                <button
                  type="button"
                  className="te-hud-btn is-danger"
                  title="Lepas / Selesai menarik jalur saat ini (Esc / Klik Kanan)"
                  onClick={() => cancelDraftTrack()}
                >
                  <X size={12} /> Selesai Tarik
                </button>
              </>
            )}
          </div>

          {/* Row 2: Quick Track Type, Electrification & Speed Presets */}
          <div className="te-hud-row is-sub">
            <span className="te-hud-tag">Tipe:</span>
            <button
              type="button"
              className={`te-chip ${!ed.buildDefaults.isDoubleTrack && !ed.buildDefaults.isDoubleDoubleTrack ? 'active' : ''}`}
              onClick={() =>
                updateDraftBuildOptions({ isDoubleTrack: false, isDoubleDoubleTrack: false })
              }
            >
              1T Single
            </button>
            <button
              type="button"
              className={`te-chip ${ed.buildDefaults.isDoubleTrack && !ed.buildDefaults.isDoubleDoubleTrack ? 'active' : ''}`}
              onClick={() =>
                updateDraftBuildOptions({ isDoubleTrack: true, isDoubleDoubleTrack: false })
              }
            >
              2T Double
            </button>
            <button
              type="button"
              className={`te-chip ${ed.buildDefaults.isDoubleDoubleTrack ? 'active' : ''}`}
              onClick={() =>
                updateDraftBuildOptions({ isDoubleTrack: true, isDoubleDoubleTrack: true })
              }
            >
              4T DDT
            </button>
            <button
              type="button"
              className={`te-chip ${ed.buildDefaults.isElectrified ? 'active' : ''}`}
              onClick={() =>
                updateDraftBuildOptions({ isElectrified: !ed.buildDefaults.isElectrified })
              }
            >
              <Zap size={10} /> LAA
            </button>
            <span className="te-hud-divider" />
            <span className="te-hud-tag">Vmax:</span>
            {[80, 100, 120, 160].map((spd) => (
              <button
                key={spd}
                type="button"
                className={`te-chip ${ed.buildDefaults.maxSpeedKmh === spd ? 'active' : ''}`}
                onClick={() => updateDraftBuildOptions({ maxSpeedKmh: spd })}
              >
                {spd}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* FLOATING ON-CANVAS EMPLASEMEN DIRECT-EDITING HUD (hidden while Fullscreen VDU is open) */}
      {ed.tool === 'emplasemen' && selSt && selStResolved && !ed.vduOpen && (
        <div className="te-canvas-hud" role="toolbar" aria-label="Mode Editing Emplasemen di Kanvas">
          <div className="te-hud-row">
            <button
              type="button"
              className="te-hud-btn active"
              title="Buka Editor Stasiun Layar Penuh (Meja VDU)"
              onClick={() => openStationVdu(selSt.id)}
            >
              <Maximize2 size={12} /> Meja VDU (Layar Penuh)
            </button>
            <span className="te-hud-divider" />
            {/* Multi-level Deck Switcher (e.g. Manggarai Lt.1 J1-J6 vs Lt.2 Layang J7-J10) */}
            {selStResolved.upperDeck && (
              <>
                <div className="te-deck-switcher" role="group" aria-label="Pilih Lantai Stasiun">
                  <button
                    type="button"
                    className={ed.activeEmplasemenDeck === 'ground' ? 'active' : ''}
                    onClick={() => setActiveEmplasemenDeck('ground')}
                  >
                    <Layers size={11} /> Lt. 1 (J1–J
                    {selStResolved.tracks.filter((t) => typeof t.trackNo === 'number').length})
                  </button>
                  <button
                    type="button"
                    className={ed.activeEmplasemenDeck === 'upper' ? 'active is-upper' : ''}
                    onClick={() => setActiveEmplasemenDeck('upper')}
                  >
                    <Layers size={11} /> Lt. 2 Layang (J
                    {selStResolved.upperDeck.tracks.find((t) => typeof t.trackNo === 'number')?.trackNo ?? 7}–J
                    {Math.max(
                      ...selStResolved.upperDeck.tracks.map((t) => t.trackNo ?? 0),
                      10
                    )})
                  </button>
                </div>
                <span className="te-hud-divider" />
              </>
            )}

            {(
              [
                ['select', 'Pilih & Geser', MousePointerClick],
                ['place_wesel', '+ Wesel Snap', GitBranch],
                ['place_track', '+ Jalur', Spline],
                ['place_platform', '+ Peron', LayoutGrid],
                ['place_signal', '+ Sinyal', TrafficCone],
              ] as Array<[EmplasemenCanvasMode, string, typeof MousePointerClick]>
            ).map(([modeId, lbl, Icon]) => (
              <button
                key={modeId}
                type="button"
                className={`te-hud-btn ${ed.emplasemenCanvasMode === modeId ? 'active' : ''}`}
                onClick={() => setEmplasemenCanvasMode(modeId)}
              >
                <Icon size={12} />
                <span>{lbl}</span>
              </button>
            ))}

            <span className="te-hud-divider" />

            <button
              type="button"
              className={`te-hud-btn ${ed.emplasemenShowGrid ? 'is-on' : ''}`}
              title="Tampilkan / sembunyikan grid snap lokal stasiun"
              onClick={() => setEmplasemenShowGrid(!ed.emplasemenShowGrid)}
            >
              <Grid3x3 size={12} />
              <span>Grid</span>
            </button>
            <button
              type="button"
              className="te-hud-btn"
              title="Fokus & Zoom ke Emplasemen"
              onClick={() => focusMapLocation(selSt.lat, selSt.lng, 18)}
            >
              <Crosshair size={12} />
            </button>
          </div>

          {/* Contextual Sub-Options Strip (Chip-based, Zero Dropdowns!) */}
          {ed.emplasemenCanvasMode === 'place_wesel' && (
            <div className="te-hud-row is-sub">
              <span className="te-hud-tag">Jenis:</span>
              {(
                [
                  ['auto', 'Otomatis'],
                  ['turnout', 'Belok'],
                  ['scissor', 'Inggris (X)'],
                  ['depot_lead', 'Depo'],
                  ['freight_lead', 'Kargo'],
                ] as Array<[EmplasemenWeselKindOption, string]>
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`te-chip ${ed.emplasemenWeselKind === k ? 'active' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenWeselKind: k })}
                >
                  {lbl}
                </button>
              ))}
              {ed.weselDraft ? (
                <span className="te-hud-step is-step2">
                  Asal: <b>{ed.weselDraft.fromLabel}</b> → Klik titik tujuan
                  <button
                    type="button"
                    className="te-mini-btn"
                    onClick={() => setWeselDraft(null)}
                  >
                    Batal
                  </button>
                </span>
              ) : (
                <span className="te-hud-step">1. Klik titik asal di jalur / ujung rel</span>
              )}
            </div>
          )}

          {ed.emplasemenCanvasMode === 'place_track' && (
            <div className="te-hud-row is-sub">
              <span className="te-hud-tag">Tipe Jalur:</span>
              {(
                [
                  ['passing_loop', 'Belok (Loop)'],
                  ['mainline', 'Utama'],
                  ['dead_end', 'Buntu'],
                  ['depot_siding', 'Depo'],
                  ['freight_siding', 'Kargo'],
                ] as const
              ).map(([role, lbl]) => (
                <button
                  key={role}
                  type="button"
                  className={`te-chip ${ed.emplasemenTrackRole === role ? 'active' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenTrackRole: role })}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {ed.emplasemenCanvasMode === 'place_platform' && (
            <div className="te-hud-row is-sub">
              <span className="te-hud-tag">Tipe Peron:</span>
              {(
                [
                  ['island', 'Peron Pulau (Tengah)'],
                  ['side', 'Peron Sisi (Pinggir)'],
                ] as const
              ).map(([kind, lbl]) => (
                <button
                  key={kind}
                  type="button"
                  className={`te-chip ${ed.emplasemenPlatformKind === kind ? 'active' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenPlatformKind: kind })}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {ed.emplasemenCanvasMode === 'place_signal' && (
            <div className="te-hud-row is-sub">
              <span className="te-hud-tag">Sinyal:</span>
              {(
                [
                  ['starter', 'SK (Keluar)'],
                  ['home', 'SM (Masuk)'],
                  ['shunt', 'SL (Langsir)'],
                ] as const
              ).map(([kind, lbl]) => (
                <button
                  key={kind}
                  type="button"
                  className={`te-chip ${ed.emplasemenSignalKind === kind ? 'active' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenSignalKind: kind })}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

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
                      <div className="te-field">
                        <span>Tipe Depo</span>
                        <div className="te-preset-row">
                          {(
                            [
                              ['mixed', 'Campuran'],
                              ['krl', 'Khusus KRL'],
                              ['intercity', 'Loko / KAJJ'],
                            ] as const
                          ).map(([dt, lbl]) => (
                            <button
                              key={dt}
                              type="button"
                              className={`te-chip ${ed.addStationPreset.depotType === dt ? 'active' : ''}`}
                              onClick={() => setAddStationPreset({ depotType: dt })}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="te-field">
                        <span>
                          Jumlah Jalur Depo (D1–D{ed.addStationPreset.depotSidingCount})
                        </span>
                        <div className="te-stepper">
                          <button
                            type="button"
                            disabled={ed.addStationPreset.depotSidingCount <= 1}
                            onClick={() =>
                              setAddStationPreset({
                                depotSidingCount: Math.max(1, ed.addStationPreset.depotSidingCount - 1),
                              })
                            }
                          >
                            −
                          </button>
                          <span>{ed.addStationPreset.depotSidingCount} Jalur</span>
                          <button
                            type="button"
                            disabled={ed.addStationPreset.depotSidingCount >= 8}
                            onClick={() =>
                              setAddStationPreset({
                                depotSidingCount: Math.min(8, ed.addStationPreset.depotSidingCount + 1),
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
        <span className="te-hintbar-text">{liveHintText}</span>
        {ed.lastSavedAt && (
          <span className="te-hintbar-saved">
            Tersimpan: {new Date(ed.lastSavedAt).toLocaleTimeString('id-ID')}
          </span>
        )}
      </div>

      {/* FULLSCREEN VDU STATION EMPLASEMEN EDITOR */}
      {ed.vduOpen && selSt && <StationVduEditor stationId={selSt.id} />}

      {/* RESET ALL CONFIRMATION DIALOG (Prevents accidental data wipe!) */}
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
            aria-label="Konfirmasi Reset Semua Perubahan Peta"
            onClick={() => setConfirmResetOpen(false)}
          >
            <div className="te-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <div className="te-confirm-title">Reset Semua Perubahan Track Editor?</div>
              <div className="te-confirm-body">
                Anda akan mengembalikan seluruh peta ke kondisi bawaan:
                <ul>
                  <li><b>{customStCount}</b> stasiun / depo buatan baru</li>
                  <li><b>{customSegCount}</b> jalur rel baru</li>
                  <li><b>{layoutCount}</b> layout emplasemen / wesel / policy</li>
                  <li><b>{editedCount}</b> ubahan stasiun &amp; segmen eksisting</li>
                </ul>
                <div className="te-confirm-note">
                  Tenang: sistem otomatis menyimpan <b>Backup Terakhir</b> sebelum reset. Anda tetap
                  bisa memulihkannya lewat tombol <b>Pulihkan Backup (ikon jam)</b> di toolbar atau{' '}
                  <b>Ctrl+Z</b>.
                </div>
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
                  <RotateCcw size={12} /> Ya, Reset Semua
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
