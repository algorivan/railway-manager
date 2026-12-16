import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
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

const LazyPreviewCanvas = lazy(() => import('./RollingStockPreviewCanvas'));

export interface RollingStockPreviewModalProps {
  initialVariantId?: string;
  game?: GameState | null;
  standalone?: boolean;
  onClose?: () => void;
  onJumpToResearchNode?: (nodeId: string) => void;
}

export function RollingStockPreviewModal({
  initialVariantId,
  game,
  standalone = false,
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

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: standalone ? 0 : 12,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Inspeksi 3D Rolling Stock Non-KRL Indonesia"
    >
      <div
        style={{
          width: standalone ? '100vw' : 'min(1260px, 100%)',
          height: standalone ? '100vh' : 'min(820px, 95vh)',
          background: '#f8fafc',
          color: '#0f172a',
          borderRadius: standalone ? 0 : 14,
          border: standalone ? 'none' : '1px solid #cbd5e1',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Top Inspector Bar */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            background: '#0f172a',
            color: '#f8fafc',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Box size={18} color="#38bdf8" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Inspektor 3D Rolling Stock Non-KRL · Plat {String(variant.plateNo).padStart(2, '0')} — {variant.code}
              </div>
              <div className="mono" style={{ fontSize: 10.5, color: '#94a3b8' }}>
                {variant.referenceUnitCode} · {variant.era}
                {variant.workingLabel ? ` · ${variant.workingLabel}` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {unlockedNodes && (
              <button
                type="button"
                className="game-btn"
                style={{
                  fontSize: 10.5,
                  padding: '4px 9px',
                  background: isUnlocked ? 'rgba(22,163,74,0.22)' : 'rgba(124,58,237,0.28)',
                  color: isUnlocked ? '#86efac' : '#ddd6fe',
                  borderColor: isUnlocked ? 'rgba(134,239,172,0.4)' : 'rgba(221,214,254,0.35)',
                }}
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

        {/* Main 3-Column / Responsive Body */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0, flexWrap: 'nowrap', overflow: 'hidden' }}>
          {/* Left Asset Selector (25 Variants across 5 Groups) */}
          <aside
            style={{
              width: 248,
              flexShrink: 0,
              borderRight: '1px solid #cbd5e1',
              background: '#f1f5f9',
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
            }}
          >
            <div style={{ padding: 8, borderBottom: '1px solid #cbd5e1', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`game-btn ${groupFilter === 'all' ? 'primary' : ''}`}
                style={{ fontSize: 9.5, padding: '3px 7px' }}
                onClick={() => setGroupFilter('all')}
              >
                Semua (25)
              </button>
              {NON_KRL_CATALOG_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`game-btn ${groupFilter === g.id ? 'primary' : ''}`}
                  style={{ fontSize: 9.5, padding: '3px 7px' }}
                  onClick={() => setGroupFilter(g.id)}
                >
                  {g.shortLabel}
                </button>
              ))}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {filteredList.map((item) => {
                const active = item.id === variant.id;
                const itemUnlocked = unlockedNodes ? unlockedNodes.has(item.rdNodeId) : true;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectVariant(item.id)}
                    style={{
                      textAlign: 'left',
                      padding: '6px 8px',
                      borderRadius: 7,
                      border: active ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                      background: active ? '#e0f2fe' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <strong style={{ fontSize: 11, color: '#0f172a' }}>
                        #{String(item.plateNo).padStart(2, '0')} {item.code}
                      </strong>
                      {unlockedNodes && (
                        itemUnlocked ? <CheckCircle2 size={11} color="#16a34a" /> : <Lock size={11} color="#64748b" />
                      )}
                    </div>
                    <span className="mono" style={{ fontSize: 9.5, color: '#475569' }}>
                      {item.referenceUnitCode} · {item.dimensionsM.length.toFixed(1)}m
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Center Three.js Viewport + Camera Preset Bar */}
          <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative' }}>
            {/* Camera Presets Toolbar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '7px 10px',
                background: '#e2e8f0',
                borderBottom: '1px solid #cbd5e1',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {PREVIEW_CAMERA_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`game-btn ${cameraPreset === p.id ? 'primary' : ''}`}
                    style={{ fontSize: 10, padding: '4px 8px' }}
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
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={`game-btn ${showGrid ? 'primary' : ''}`}
                  style={{ fontSize: 10, padding: '4px 8px' }}
                  onClick={() => setShowGrid((v) => !v)}
                  title="Tampilkan / sembunyikan grid & rel acuan 1.067 mm"
                >
                  <Grid3x3 size={12} /> Grid
                </button>
                <button
                  type="button"
                  className="game-btn"
                  style={{ fontSize: 10, padding: '4px 8px' }}
                  onClick={() => setResetToken((n) => n + 1)}
                  title="Reset posisi kamera aktif"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>
            </div>

            {/* 3D Canvas Host */}
            <div style={{ flex: 1, position: 'relative', minHeight: 280 }}>
              <Suspense
                fallback={
                  <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 12, color: '#334155' }}>
                    Menyiapkan Engine Three.js...
                  </div>
                }
              >
                <LazyPreviewCanvas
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
              </Suspense>

              {loadState.loading && (
                <div
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    background: 'rgba(15,23,42,0.84)',
                    color: '#f8fafc',
                    padding: '6px 10px',
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                >
                  Memuat GLB {variant.id}...
                </div>
              )}
              {loadState.error && (
                <div
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    right: 12,
                    background: '#fee2e2',
                    color: '#991b1b',
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid #fca5a5',
                    fontSize: 11,
                  }}
                >
                  Gagal memuat {variant.modelPath}: {loadState.error}
                </div>
              )}

              {/* Orientation Legend Pill */}
              <div
                className="mono"
                style={{
                  position: 'absolute',
                  bottom: 10,
                  left: 10,
                  background: 'rgba(15,23,42,0.75)',
                  color: '#e2e8f0',
                  padding: '4px 8px',
                  borderRadius: 6,
                  fontSize: 9.5,
                  pointerEvents: 'none',
                }}
              >
                Seret: Orbit · Scroll/Pinch: Zoom · Ujung A = Depan (+Z) · {triCount.toLocaleString()} tris · {discoveredMeshes.length} mesh
              </div>
            </div>
          </main>

          {/* Right Inspection Panel: Layer Toggles + Discovered Mesh List + Reference Metadata */}
          <aside
            style={{
              width: 268,
              flexShrink: 0,
              borderLeft: '1px solid #cbd5e1',
              background: '#ffffff',
              padding: 10,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#334155', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Layers size={13} /> TAMPILAN KOMPONEN
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {[
                  { label: 'Atap (Roof & HVAC)', value: showRoof, toggle: () => setShowRoof((v) => !v) },
                  { label: 'Underframe & Tangki', value: showUnderframe, toggle: () => setShowUnderframe((v) => !v) },
                  { label: 'Interior (Kursi / Kabin)', value: showInterior, toggle: () => setShowInterior((v) => !v) },
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    className={`game-btn ${row.value ? 'primary' : ''}`}
                    style={{ justifyContent: 'space-between', fontSize: 10.5, padding: '5px 8px' }}
                    onClick={row.toggle}
                  >
                    <span>{row.label}</span>
                    {row.value ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                SPESIFIKASI & ACUAN
              </div>
              <p style={{ fontSize: 10.5, color: '#334155', margin: '0 0 6px', lineHeight: 1.4 }}>
                {variant.liveryDesc}
              </p>
              <div className="mono" style={{ fontSize: 9.5, color: '#475569', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div><strong>Dimensi Gim:</strong> {variant.dimensionsM.length}m × {variant.dimensionsM.width}m × {variant.dimensionsM.height}m</div>
                <div><strong>Pivot Bogie:</strong> ±{variant.dimensionsM.bogiePivot} m</div>
                <div><strong>Acuan Asli:</strong> {variant.sourcedDimensionsNote}</div>
                <div><strong>Diperkirakan:</strong> {variant.estimatedParts.join('; ')}</div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#334155', marginBottom: 5 }}>
                MESH MODEL GLB ({discoveredMeshes.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 220, overflowY: 'auto' }}>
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
                      className="mono"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '3px 6px',
                        fontSize: 9.5,
                        borderRadius: 5,
                        border: '1px solid #e2e8f0',
                        background: hidden ? '#f1f5f9' : '#f8fafc',
                        color: hidden ? '#94a3b8' : '#0f172a',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mName}</span>
                      {hidden ? <EyeOff size={11} /> : <Eye size={11} color="#0284c7" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
