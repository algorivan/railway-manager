import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Eye,
  EyeOff,
  Grid3x3,
  Layers,
  Lock,
  RotateCcw,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { getResearchState } from '../sim/researchTree';
import type { GameState } from '../sim/types';
import {
  classifyRollingStockMesh,
  NON_KRL_25_CATALOG,
  NON_KRL_CATALOG_GROUPS,
  NON_KRL_VARIANT_BY_ID,
  PREVIEW_CAMERA_PRESETS,
  type NonKrlCatalogGroupId,
  type PreviewCameraPresetId,
} from './rollingStockCatalog';

const loadPreviewCanvas = () => import('./RollingStockPreviewCanvas');
const LazyPreviewCanvas = lazy(loadPreviewCanvas);

export interface RollingStockPreviewModalProps {
  initialVariantId?: string;
  game?: GameState | null;
  standalone?: boolean;
  /** Fill a page that has its own title and back button, instead of a window over the screen */
  page?: boolean;
  /** Hold back the 3D view, for example until the page has finished sliding in */
  canvasReady?: boolean;
  /** Keep the last 3D frame on screen without drawing new ones */
  canvasPaused?: boolean;
  onClose?: () => void;
  onJumpToResearchNode?: (nodeId: string) => void;
}

export function RollingStockPreviewModal({
  initialVariantId,
  game,
  standalone = false,
  page = false,
  canvasReady = true,
  canvasPaused = false,
  onClose,
  onJumpToResearchNode,
}: RollingStockPreviewModalProps) {
  const initialVariant =
    (initialVariantId && NON_KRL_VARIANT_BY_ID[initialVariantId]) ||
    NON_KRL_VARIANT_BY_ID.K3_STD ||
    NON_KRL_25_CATALOG[0];

  const [selectedId, setSelectedId] = useState<string>(initialVariant.id);
  const [groupFilter, setGroupFilter] = useState<NonKrlCatalogGroupId | 'all'>('all');
  const [cameraPreset, setCameraPreset] = useState<PreviewCameraPresetId>('perspektif_34_atas');
  const [resetToken, setResetToken] = useState(0);
  const [showGrid, setShowGrid] = useState(true);
  const [showRoof, setShowRoof] = useState(true);
  const [showUnderframe, setShowUnderframe] = useState(true);
  const [showInterior, setShowInterior] = useState(true);
  const [hiddenMeshNames, setHiddenMeshNames] = useState<Set<string>>(() => new Set());
  const [discoveredMeshes, setDiscoveredMeshes] = useState<string[]>([]);
  const [triCount, setTriCount] = useState(0);
  const [loadState, setLoadState] = useState<{ loading: boolean; error: string | null }>({
    loading: true,
    error: null,
  });

  const variant = NON_KRL_VARIANT_BY_ID[selectedId] ?? NON_KRL_25_CATALOG[0];
  const unlockedNodes = useMemo(
    () => (game ? new Set(getResearchState(game).unlockedNodeIds) : null),
    [game]
  );

  const filteredList = useMemo(
    () =>
      groupFilter === 'all'
        ? NON_KRL_25_CATALOG
        : NON_KRL_25_CATALOG.filter((v) => v.group === groupFilter),
    [groupFilter]
  );

  const handleSelectVariant = (id: string) => {
    sfx.click();
    setSelectedId(id);
    setHiddenMeshNames(new Set());
    setShowRoof(true);
    setShowUnderframe(true);
    setShowInterior(true);
  };

  // Download the 3D code right away, even while the view itself has to wait
  useEffect(() => {
    void loadPreviewCanvas().catch(() => undefined);
  }, []);

  const handleMeshesDiscovered = useCallback((names: string[], tris: number) => {
    setDiscoveredMeshes(names);
    setTriCount(tris);
  }, []);

  const toggleSingleMesh = (meshName: string) => {
    setHiddenMeshNames((prev) => {
      const next = new Set(prev);
      if (next.has(meshName)) next.delete(meshName);
      else next.add(meshName);
      return next;
    });
  };

  const isUnlocked = unlockedNodes ? unlockedNodes.has(variant.rdNodeId) : true;

  const inspector = (
    <div className="rsp-body">
      {/* Left Asset Selector (25 Variants across 5 Groups) */}
      <aside className="rsp-list">
        <div className="rsp-groups">
          <button
            type="button"
            className={`game-btn ${groupFilter === 'all' ? 'primary' : ''} u-fs-9-5 u-p-3-7`}
            onClick={() => setGroupFilter('all')}
          >
            Semua (25)
          </button>
          {NON_KRL_CATALOG_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`game-btn ${groupFilter === g.id ? 'primary' : ''} u-fs-9-5 u-p-3-7`}
              onClick={() => setGroupFilter(g.id)}
            >
              {g.shortLabel}
            </button>
          ))}
        </div>
        <div className="rsp-variants">
          {filteredList.map((item) => {
            const active = item.id === variant.id;
            const itemUnlocked = unlockedNodes ? unlockedNodes.has(item.rdNodeId) : true;
            return (
              <button
                className="u-col u-text-left u-p-6-8 u-pointer u-gap-2"
                key={item.id}
                type="button"
                onClick={() => handleSelectVariant(item.id)}
                style={{ borderRadius: 7, border: active ? '1.5px solid #0284c7' : '1px solid #cbd5e1', background: active ? '#e0f2fe' : '#ffffff' }}
              >
                <div className="u-row u-between u-gap-4">
                  <strong className="u-fs-11" style={{ color: '#0f172a' }}>
                    #{String(item.plateNo).padStart(2, '0')} {item.code}
                  </strong>
                  {unlockedNodes && (
                    itemUnlocked ? <CheckCircle2 size={11} color="#16a34a" /> : <Lock size={11} color="#64748b" />
                  )}
                </div>
                <span className="mono u-fs-9-5" style={{ color: '#475569' }}>
                  {item.referenceUnitCode} · {item.dimensionsM.length.toFixed(1)}m
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center Three.js Viewport + Camera Preset Bar */}
      <main className="rsp-view">
        {/* Camera Presets Toolbar */}
        <div className="rsp-toolbar">
          <div className="rsp-presets">
            {PREVIEW_CAMERA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`game-btn ${cameraPreset === p.id ? 'primary' : ''} u-fs-10 u-p-4-8`}
                onClick={() => {
                  sfx.click();
                  setCameraPreset(p.id);
                  setResetToken((n) => n + 1);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="u-flex u-gap-4">
            <button
              type="button"
              className={`game-btn ${showGrid ? 'primary' : ''} u-fs-10 u-p-4-8`}
              onClick={() => setShowGrid((v) => !v)}
              title="Tampilkan / sembunyikan grid & rel acuan 1.067 mm"
            >
              <Grid3x3 size={12} /> Grid
            </button>
            <button
              type="button"
              className="game-btn u-fs-10 u-p-4-8"
              onClick={() => setResetToken((n) => n + 1)}
              title="Reset posisi kamera aktif"
            >
              <RotateCcw size={12} /> Reset
            </button>
          </div>
        </div>

        {/* 3D Canvas Host */}
        <div className="rsp-canvas">
          <Suspense
            fallback={
              <div className="u-grid u-fs-12 u-c-slate-ink" style={{ position: 'absolute', inset: 0, placeItems: 'center' }}>
                Menyiapkan Engine Three.js...
              </div>
            }
          >
            {canvasReady && (
              <LazyPreviewCanvas
                paused={canvasPaused}
                variant={variant}
                cameraPreset={cameraPreset}
                resetToken={resetToken}
                showGrid={showGrid}
                showRoof={showRoof}
                showUnderframe={showUnderframe}
                showInterior={showInterior}
                hiddenMeshNames={hiddenMeshNames}
                onMeshesDiscovered={handleMeshesDiscovered}
                onLoadStateChange={setLoadState}
              />
            )}
          </Suspense>

          {loadState.loading && (
            <div
              className="u-p-6-10 u-r-8 u-fs-11"
              style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(15,23,42,0.84)', color: '#f8fafc' }}
            >
              Memuat GLB {variant.id}...
            </div>
          )}
          {loadState.error && (
            <div
              className="u-r-8 u-fs-11"
              style={{ position: 'absolute', top: 12, left: 12, right: 12, background: '#fee2e2', color: '#991b1b', padding: '8px 12px', border: '1px solid #fca5a5' }}
            >
              Gagal memuat {variant.modelPath}: {loadState.error}
            </div>
          )}

          {/* Orientation Legend Pill */}
          <div
            className="mono u-p-4-8 u-fs-9-5"
            style={{ position: 'absolute', bottom: 10, left: 10, background: 'rgba(15,23,42,0.75)', color: '#e2e8f0', borderRadius: 6, pointerEvents: 'none' }}
          >
            Seret: Orbit · Scroll/Pinch: Zoom · Ujung A = Depan (+Z) · {triCount.toLocaleString()} tris · {discoveredMeshes.length} mesh
          </div>
        </div>
      </main>

      {/* Right Inspection Panel: Layer Toggles + Discovered Mesh List + Reference Metadata */}
      <aside className="rsp-info">
        {page && (
          <div>
            <strong className="rsp-name">{variant.code}</strong>
            <div className="mono u-fs-10-5" style={{ color: '#475569' }}>
              {variant.referenceUnitCode} · {variant.era}
            </div>
          </div>
        )}
        <div>
          <div className="u-row u-fs-10-5 u-fw-800 u-c-slate-ink u-gap-5" style={{ marginBottom: 6 }}>
            <Layers size={13} /> TAMPILAN KOMPONEN
          </div>
          <div className="u-col u-gap-5">
            {[
              { label: 'Atap (Roof & HVAC)', value: showRoof, toggle: () => setShowRoof((v) => !v) },
              { label: 'Underframe & Tangki', value: showUnderframe, toggle: () => setShowUnderframe((v) => !v) },
              { label: 'Interior (Kursi & Kabin)', value: showInterior, toggle: () => setShowInterior((v) => !v) },
            ].map((row) => (
              <button
                key={row.label}
                type="button"
                className={`game-btn ${row.value ? 'primary' : ''} u-between u-fs-10-5 u-p-5-8`}
                onClick={row.toggle}
              >
                <span>{row.label}</span>
                {row.value ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
            ))}
          </div>
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
          <div className="u-fs-10-5 u-fw-800 u-c-slate-ink u-mb-4">
            SPESIFIKASI & ACUAN
          </div>
          <p className="u-fs-10-5 u-c-slate-ink" style={{ margin: '0 0 6px', lineHeight: 1.4 }}>
            {variant.liveryDesc}
          </p>
          <div className="mono u-col u-fs-9-5 u-gap-3" style={{ color: '#475569' }}>
            <div><strong>Dimensi Gim:</strong> {variant.dimensionsM.length}m × {variant.dimensionsM.width}m × {variant.dimensionsM.height}m</div>
            <div><strong>Pivot Bogie:</strong> ±{variant.dimensionsM.bogiePivot} m</div>
            <div><strong>Acuan Asli:</strong> {variant.sourcedDimensionsNote}</div>
            <div><strong>Diperkirakan:</strong> {variant.estimatedParts.join('; ')}</div>
          </div>
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
          <div className="u-fs-10-5 u-fw-800 u-c-slate-ink" style={{ marginBottom: 5 }}>
            MESH MODEL GLB ({discoveredMeshes.length})
          </div>
          <div className="u-col u-gap-3 u-scroll-y" style={{ maxHeight: 220 }}>
            {discoveredMeshes.map((mName) => {
              const cat = classifyRollingStockMesh(mName);
              const hidden =
                hiddenMeshNames.has(mName) ||
                (cat === 'roof' && !showRoof) ||
                (cat === 'underframe' && !showUnderframe) ||
                (cat === 'interior' && !showInterior);
              return (
                <button
                  key={mName}
                  type="button"
                  onClick={() => toggleSingleMesh(mName)}
                  className="mono u-row u-between u-p-3-6 u-fs-9-5 u-pointer"
                  style={{ borderRadius: 5, border: '1px solid #e2e8f0', background: hidden ? '#f1f5f9' : '#f8fafc', color: hidden ? '#94a3b8' : '#0f172a' }}
                >
                  <span className="u-truncate">{mName}</span>
                  {hidden ? <EyeOff size={11} /> : <Eye size={11} color="#0284c7" />}
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );

  if (page) return inspector;

  return (
    <div
      className="u-row u-justify-center"
      style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(15, 23, 42, 0.86)', padding: standalone ? 0 : 12 }}
      role="dialog"
      aria-modal="true"
      aria-label="Inspeksi 3D Rolling Stock Non-KRL Indonesia"
    >
      <div
        className="u-col u-clip"
        style={{ width: standalone ? '100vw' : 'min(1260px, 100%)', height: standalone ? '100vh' : 'min(820px, 95vh)', background: '#f8fafc', color: '#0f172a', borderRadius: standalone ? 0 : 14, border: standalone ? 'none' : '1px solid #cbd5e1', boxShadow: '0 24px 60px rgba(15, 23, 42, 0.45)' }}
      >
        {/* Top Inspector Bar */}
        <header
          className="u-row u-between u-gap-10 u-shrink-0"
          style={{ padding: '10px 14px', background: '#0f172a', color: '#f8fafc' }}
        >
          <div className="u-row u-gap-10 u-min-w-0">
            <Box size={18} color="#38bdf8" />
            <div className="u-min-w-0">
              <div className="u-truncate u-fs-13 u-fw-800">
                Inspektor 3D Rolling Stock Non-KRL · Plat {String(variant.plateNo).padStart(2, '0')} — {variant.code}
              </div>
              <div className="mono u-fs-10-5" style={{ color: '#94a3b8' }}>
                {variant.referenceUnitCode} · {variant.era}
                {variant.workingLabel ? ` · ${variant.workingLabel}` : ''}
              </div>
            </div>
          </div>

          <div className="u-row u-gap-8">
            {unlockedNodes && (
              <button
                type="button"
                className="game-btn u-fs-10-5 u-p-4-9"
                style={{ background: isUnlocked ? 'rgba(22,163,74,0.22)' : 'rgba(124,58,237,0.28)', color: isUnlocked ? '#86efac' : '#ddd6fe', borderColor: isUnlocked ? 'rgba(134,239,172,0.4)' : 'rgba(221,214,254,0.35)' }}
                onClick={() => {
                  onJumpToResearchNode?.(variant.rdNodeId);
                  onClose?.();
                }}
              >
                {isUnlocked ? <CheckCircle2 size={12} /> : <Lock size={12} />}
                {isUnlocked ? 'Riset R&D Aktif' : 'Buka di Pohon R&D'}
              </button>
            )}
            {onClose && (
              <button
                type="button"
                className="panel-close"
                aria-label="Tutup inspektor 3D"
                style={{ color: '#e2e8f0' }}
                onClick={() => {
                  sfx.click();
                  onClose();
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
        </header>

        {inspector}
      </div>
    </div>
  );
}
