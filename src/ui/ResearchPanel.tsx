import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Layers,
  Lock,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
  TrainFront,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import {
  CAREER_EXPANSIONS,
  RESEARCH_NODE_MAP,
  RESEARCH_TREE_NODES,
  canFulfillResearchComponent,
  canUnlockResearchNode,
  getResearchComponentProgress,
  getResearchState,
  type ResearchNodeDef,
} from '../sim/researchTree';
import { useGameStore } from '../store/useGameStore';
import { getTutorialResearchRequirements } from '../sim/tutorialDialogue';
import { formatRupiahCompact } from './format';
import { InfoGuideButton } from './GuidebookPanel';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';

const NODE_W = 186;
const NODE_H = 92;
const COL_GAP = 54;
const ROW_GAP = 26;
const PAD_X = 28;
const PAD_Y = 30;

function getNodePos(node: ResearchNodeDef): { x: number; y: number } {
  return {
    x: PAD_X + node.tier * (NODE_W + COL_GAP),
    y: PAD_Y + node.row * (NODE_H + ROW_GAP),
  };
}

const BRANCH_COLORS: Record<ResearchNodeDef['branch'], string> = {
  traction: '#0284c7',
  coach_eco: '#0f766e',
  coach_exec: '#1e3a8a',
  hospitality: '#b45309',
  expansion: '#7c3aed',
};

interface AnchorRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

function rectFromElement(el: HTMLElement): AnchorRect {
  const r = el.getBoundingClientRect();
  return {
    left: r.left,
    right: r.right,
    top: r.top,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

function computePopoverStyle(anchor: AnchorRect | null): { left: number; top: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const popW = Math.min(378, vw - 24);
  const estH = 390;

  if (!anchor) {
    return {
      left: Math.max(12, Math.round((vw - popW) / 2)),
      top: Math.max(76, Math.round((vh - estH) / 2)),
    };
  }

  let left = anchor.right + 14;
  if (left + popW > vw - 12) {
    left = anchor.left - popW - 14;
  }
  if (left < 12) {
    left = Math.max(12, Math.min(vw - popW - 12, anchor.left + anchor.width / 2 - popW / 2));
  }

  let top = anchor.top - 12;
  if (top + estH > vh - 14) {
    top = vh - estH - 14;
  }
  if (top < 64) {
    top = 64;
  }

  return { left: Math.round(left), top: Math.round(top) };
}

export function ResearchPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const fulfillResearchComponent = useGameStore((s) => s.fulfillResearchComponent);
  const unlockResearchNode = useGameStore((s) => s.unlockResearchNode);
  const fundResearchGrant = useGameStore((s) => s.fundResearchGrant);
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);

  const [tab, setTab] = useState<'tree' | 'expansions'>('tree');
  const [hovered, setHovered] = useState<{ id: string; rect: AnchorRect } | null>(null);
  const [pinned, setPinned] = useState<{ id: string; rect: AnchorRect | null } | null>(null);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState<number>(1);
  const viewportRef = useRef<HTMLDivElement>(null);

  const research = getResearchState(game);
  const unlockedSet = useMemo(() => new Set(research.unlockedNodeIds), [research.unlockedNodeIds]);

  const canvasW = PAD_X * 2 + 6 * NODE_W + 5 * COL_GAP;
  const canvasH = PAD_Y * 2 + 4 * NODE_H + 3 * ROW_GAP + 14;

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const vw = Math.max(320, el.clientWidth - 44);
      const vh = Math.max(300, el.clientHeight - 76);
      const sx = vw / canvasW;
      const sy = vh / canvasH;
      const next = Math.min(1.06, Math.max(0.56, Math.min(sx, sy)));
      setFitScale(Number(next.toFixed(3)));
    };
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [canvasW, canvasH, tab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pinned) setPinned(null);
        else setActivePanel(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pinned, setActivePanel]);

  if (!game) return null;

  const tutorialRequirements = getTutorialResearchRequirements(game);

  const activeScale = manualZoom ?? fitScale;
  const activePopover = pinned ?? hovered;
  const activeNode = activePopover ? RESEARCH_NODE_MAP[activePopover.id] ?? null : null;
  const isPinned = Boolean(pinned);

  const renderFloatingPopover = () => {
    if (!activeNode || !activePopover) return null;
    const isUnlocked = unlockedSet.has(activeNode.id);
    const compProgress = getResearchComponentProgress(game, activeNode.id);
    const unlockCheck = canUnlockResearchNode(game, activeNode.id);
    const pos = computePopoverStyle(activePopover.rect);

    return (
      <div
        className={`rd-floating-popover${isPinned ? '' : ' is-preview'}`}
        style={{ left: pos.left, top: pos.top }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Detail riset ${activeNode.title}`}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <span
                className="badge-tag mono"
                style={{ background: BRANCH_COLORS[activeNode.branch], color: '#fff', fontSize: 8.5 }}
              >
                TIER {activeNode.tier} · {activeNode.eraLabel}
              </span>
              {isUnlocked && (
                <span className="badge-tag" style={{ background: 'var(--emerald)', color: '#fff', fontSize: 8.5 }}>
                  AKTIF
                </span>
              )}
              {!isPinned && (
                <span className="mono" style={{ fontSize: 8.5, color: 'var(--muted)' }}>
                  Klik untuk sematkan
                </span>
              )}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--ink)', marginTop: 4, lineHeight: 1.25 }}>
              {activeNode.title}
            </div>
          </div>
          {isPinned && (
            <button
              type="button"
              className="panel-close light-bg"
              style={{ width: 24, height: 24, flexShrink: 0 }}
              aria-label="Tutup detail riset"
              onClick={() => setPinned(null)}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Concise Description (only inside floating detail card!) */}
        <div style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.4 }}>
          {activeNode.shortDesc}
        </div>

        {/* Prerequisites */}
        {activeNode.prereqIds.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 10 }}>
            <span style={{ color: 'var(--muted)', fontWeight: 700 }}>Prasyarat:</span>
            {activeNode.prereqIds.map((pid) => {
              const p = RESEARCH_NODE_MAP[pid];
              const ok = unlockedSet.has(pid);
              return (
                <span
                  key={pid}
                  className="mono"
                  style={{
                    fontWeight: 800,
                    color: ok ? 'var(--emerald)' : 'var(--vermilion)',
                  }}
                >
                  {ok ? '✓' : '○'} {p?.title ?? pid}
                </span>
              );
            })}
          </div>
        )}

        {/* Engineering Component Checklist (MUST be fulfilled before unlocking stage!) */}
        {compProgress.total > 0 && (
          <div style={{ display: 'grid', gap: 5, paddingTop: 6, borderTop: '1px solid var(--rule-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--ink)' }}>
                KOMPONEN WAJIB ({compProgress.done}/{compProgress.total})
              </span>
              <span
                className="mono"
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  color: compProgress.allMet ? 'var(--emerald)' : 'var(--kai-orange)',
                }}
              >
                {compProgress.allMet ? 'SIAP BUKA' : `Sisa ${compProgress.remaining}`}
              </span>
            </div>
            {compProgress.items.map(({ def, fulfilled }) => {
              const compCheck = canFulfillResearchComponent(game, activeNode.id, def.id);
              return (
                <div key={def.id} className={`rd-comp-row${fulfilled ? ' done' : ''}`}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <span
                        className="mono"
                        style={{
                          fontSize: 8.5,
                          fontWeight: 800,
                          color: fulfilled ? '#15803d' : 'var(--cobalt)',
                        }}
                      >
                        {def.code}
                      </span>
                      <strong style={{ fontSize: 10.5, color: 'var(--ink)' }}>{def.name}</strong>
                    </div>
                    {!fulfilled && (
                      <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                        {def.rpCost} RP · {formatRupiahCompact(def.cashCost)}
                      </div>
                    )}
                  </div>
                  {fulfilled ? (
                    <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: '#15803d', flexShrink: 0 }}>
                      ✓ Siap
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="game-btn primary"
                      style={{ padding: '4px 8px', fontSize: 9.5, flexShrink: 0 }}
                      disabled={!compCheck.ok}
                      title={compCheck.reason ?? `Penuhi ${def.name}`}
                      onClick={() => fulfillResearchComponent(activeNode.id, def.id)}
                    >
                      Penuhi
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Unlocked Rolling Stock Sprite Previews */}
        {((activeNode.unlocksLocos?.length ?? 0) > 0 ||
          (activeNode.unlocksCarriages?.length ?? 0) > 0) && (
          <div style={{ display: 'grid', gap: 5, paddingTop: 6, borderTop: '1px solid var(--rule-soft)' }}>
            <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--muted)' }}>MEMBUKA SARANA</span>
            {activeNode.unlocksLocos?.map((lid) => {
              const l = LOCO_CATALOG[lid];
              if (!l) return null;
              return (
                <div key={lid} className="rd-unlock-preview-chip">
                  <div style={{ width: 92, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <RealTrainUnitSvg kind="loco" specId={lid} livery="modern" compact hideBadge />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800 }}>{l.code}</div>
                    <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                      {l.maxSpeedKmh} km/j · {l.maxCarriages} kereta
                    </div>
                  </div>
                </div>
              );
            })}
            {activeNode.unlocksCarriages?.map((cid) => {
              const c = CARRIAGE_CATALOG[cid];
              if (!c) return null;
              return (
                <div key={cid} className="rd-unlock-preview-chip">
                  <div style={{ width: 112, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <RealTrainUnitSvg kind="coach" specId={cid} livery="modern" compact hideBadge />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800 }}>
                      {c.code} · {c.name}
                    </div>
                    <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                      {c.seats > 0 ? `${c.seats} kursi · Nyaman ${c.comfort}` : `+${c.powerKw} kW / Restorasi`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Final Unlock Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            paddingTop: 7,
            borderTop: '1px solid var(--rule-soft)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div className="mono" style={{ fontSize: 11, fontWeight: 800, color: '#7c3aed' }}>
              {activeNode.rpCost} RP · {formatRupiahCompact(activeNode.cashCost)}
            </div>
            {!isUnlocked && unlockCheck.reason && (
              <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--vermilion)' }}>
                {unlockCheck.reason}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`game-btn ${isUnlocked ? 'success' : 'primary'}`}
            style={{ padding: '7px 12px', fontSize: 10.5, flexShrink: 0 }}
            disabled={isUnlocked || !unlockCheck.ok}
            onClick={() => unlockResearchNode(activeNode.id)}
          >
            {isUnlocked ? (
              <>
                <CheckCircle2 size={12} /> Aktif
              </>
            ) : (
              <>
                <Zap size={12} /> Buka Riset
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fullpage-workspace" role="region" aria-label="Halaman Research and Development">
      <div className="fullpage-panel">
        <div className="panel-header">
          <div className="panel-title">
            <button
              type="button"
              className="fullpage-back-btn"
              onClick={() => {
                sfx.click();
                setActivePanel(null);
              }}
            >
              <ArrowLeft size={13} /> Peta
            </button>
            <FlaskConical size={16} />
            <span>Research &amp; Development (R&amp;D)</span>
            <InfoGuideButton topic="rd" />
          </div>
          <button
            type="button"
            className="panel-close"
            aria-label="Tutup R&D"
            onClick={() => setActivePanel(null)}
          >
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          <button
            type="button"
            className={`tab-btn ${tab === 'tree' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setTab('tree');
            }}
          >
            Pohon Riset ({research.unlockedNodeIds.length}/{RESEARCH_TREE_NODES.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'expansions' ? 'active' : ''}`}
            onClick={() => {
              sfx.click();
              setPinned(null);
              setHovered(null);
              setTab('expansions');
            }}
          >
            Ekspansi Karir ({research.unlockedExpansions.length}/{CAREER_EXPANSIONS.length})
          </button>
        </div>

        {/* Slim Compact Metrics & Funding Bar (Zero Wordy Paragraphs) */}
        <div className="rd-workspace-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>RP</span>
              <strong className="mono" style={{ fontSize: 16, fontWeight: 900, color: '#7c3aed' }}>
                {Math.floor(research.researchPoints)}
              </strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>KAS</span>
              <strong className="mono" style={{ fontSize: 14, fontWeight: 800, color: 'var(--emerald)' }}>
                {formatRupiahCompact(game.cash)}
              </strong>
            </div>
            <button
              type="button"
              className="game-btn primary"
              style={{ padding: '5px 10px', fontSize: 10.5 }}
              disabled={game.cash < 2_000_000_000}
              onClick={fundResearchGrant}
            >
              <Sparkles size={12} /> +20 RP (Rp 2 M)
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10 }}>
            <span className="mono" style={{ color: '#15803d', fontWeight: 700 }}>● Aktif</span>
            <span className="mono" style={{ color: 'var(--cobalt)', fontWeight: 700 }}>● Tersedia</span>
            <span className="mono" style={{ color: 'var(--muted)', fontWeight: 700 }}>● Terkunci</span>
          </div>
        </div>

        {game.tutorialStep === 9 && (
          <div className="rd-workspace-bar" aria-label="Persiapan Rangkaian Kontrak">
            {tutorialRequirements.length ? (
              <>
                <strong>Sarana Wajib / R&D</strong>
                <div className="rd-tutorial-actions">
                  {tutorialRequirements.map((node) => (
                    <button key={node.id} type="button" className="game-btn" onClick={(event) => {
                      setTab('tree');
                      setPinned({ id: node.id, rect: event.currentTarget.getBoundingClientRect() });
                    }}>{node.title}</button>
                  ))}
                </div>
              </>
            ) : (
              <button type="button" className="game-btn primary" onClick={() => openFleetAssembly()}>
                Buka Armada / Rakit
              </button>
            )}
          </div>
        )}

        {tab === 'tree' ? (
          <div
            ref={viewportRef}
            className="rd-stage-viewport"
            onClick={() => setPinned(null)}
          >
            <div className="rd-stage-inner">
              <div
                style={{
                  width: Math.round(canvasW * activeScale),
                  height: Math.round(canvasH * activeScale),
                  position: 'relative',
                  flexShrink: 0,
                }}
              >
                <div
                  className="rd-tree-canvas"
                  style={{
                    width: canvasW,
                    height: canvasH,
                    transform: `scale(${activeScale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  {/* Tier Column Headers */}
                  {[0, 1, 2, 3, 4, 5].map((tier) => (
                    <div
                      key={tier}
                      className="rd-tier-label mono"
                      style={{ left: PAD_X + tier * (NODE_W + COL_GAP), width: NODE_W }}
                    >
                      TIER {tier}
                    </div>
                  ))}

                  {/* SVG Connector Edges */}
                  <svg
                    width={canvasW}
                    height={canvasH}
                    style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
                  >
                    {RESEARCH_TREE_NODES.map((node) => {
                      const dst = getNodePos(node);
                      const dstUnlocked = unlockedSet.has(node.id);
                      return node.prereqIds.map((pid) => {
                        const parent = RESEARCH_NODE_MAP[pid];
                        if (!parent) return null;
                        const src = getNodePos(parent);
                        const x1 = src.x + NODE_W;
                        const y1 = src.y + NODE_H / 2 + 12;
                        const x2 = dst.x;
                        const y2 = dst.y + NODE_H / 2 + 12;
                        const mx = (x1 + x2) / 2;
                        const parentUnlocked = unlockedSet.has(pid);
                        const stroke = dstUnlocked
                          ? '#16a34a'
                          : parentUnlocked
                            ? '#005a9c'
                            : '#cbd5e1';
                        return (
                          <path
                            key={`${pid}->${node.id}`}
                            d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={dstUnlocked ? 2.8 : parentUnlocked ? 2.2 : 1.6}
                            strokeDasharray={parentUnlocked ? undefined : '5 4'}
                          />
                        );
                      });
                    })}
                  </svg>

                  {/* Compact Non-Wordy Tree Nodes (Hover Preview + Click Pin) */}
                  {RESEARCH_TREE_NODES.map((node) => {
                    const pos = getNodePos(node);
                    const unlocked = unlockedSet.has(node.id);
                    const prereqsMet = node.prereqIds.every((pid) => unlockedSet.has(pid));
                    const comp = getResearchComponentProgress(game, node.id);
                    const isFocused = activePopover?.id === node.id;
                    const accent = BRANCH_COLORS[node.branch];

                    return (
                      <button
                        key={node.id}
                        type="button"
                        className={`rd-node-card ${unlocked ? 'unlocked' : prereqsMet ? 'available' : 'locked'} ${isFocused ? 'selected' : ''}`}
                        style={{
                          left: pos.x,
                          top: pos.y + 12,
                          width: NODE_W,
                          height: NODE_H,
                          borderTop: `3.5px solid ${unlocked ? '#16a34a' : accent}`,
                        }}
                        onMouseEnter={(e) => {
                          if (!pinned) {
                            setHovered({ id: node.id, rect: rectFromElement(e.currentTarget) });
                          }
                        }}
                        onMouseLeave={() => {
                          setHovered((cur) => (cur?.id === node.id ? null : cur));
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.click();
                          const rect = rectFromElement(e.currentTarget);
                          setHovered(null);
                          setPinned((cur) => (cur?.id === node.id ? null : { id: node.id, rect }));
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            width: '100%',
                            gap: 4,
                          }}
                        >
                          <span
                            className="mono"
                            style={{ fontSize: 8.5, fontWeight: 800, color: unlocked ? '#15803d' : accent }}
                          >
                            {node.eraLabel}
                          </span>
                          {unlocked ? (
                            <CheckCircle2 size={13} color="#16a34a" />
                          ) : prereqsMet ? (
                            <span className="mono" style={{ fontSize: 8.5, fontWeight: 800, color: '#7c3aed' }}>
                              {node.rpCost} RP
                            </span>
                          ) : (
                            <Lock size={11} color="#94a3b8" />
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: 'var(--ink)',
                            textAlign: 'left',
                            lineHeight: 1.2,
                          }}
                        >
                          {node.title}
                        </div>

                        <div
                          className="mono"
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            width: '100%',
                            marginTop: 'auto',
                            fontSize: 8.5,
                            color: 'var(--muted)',
                          }}
                        >
                          <span>
                            {unlocked
                              ? 'Aktif'
                              : comp.total > 0
                                ? `Komp ${comp.done}/${comp.total}`
                                : 'Dasar'}
                          </span>
                          {!unlocked && node.cashCost > 0 && (
                            <span>{formatRupiahCompact(node.cashCost)}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Zoom / Fit Controls */}
            <div className="rd-zoom-controls" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="game-btn"
                style={{ padding: '4px 6px' }}
                aria-label="Perkecil kanvas riset"
                onClick={() => setManualZoom(Math.max(0.5, Number((activeScale - 0.12).toFixed(2))))}
              >
                <Minus size={12} />
              </button>
              <button
                type="button"
                className="game-btn"
                style={{ padding: '4px 8px', fontSize: 10 }}
                onClick={() => setManualZoom(null)}
              >
                <Maximize2 size={11} /> Fit {Math.round(activeScale * 100)}%
              </button>
              <button
                type="button"
                className="game-btn"
                style={{ padding: '4px 6px' }}
                aria-label="Perbesar kanvas riset"
                onClick={() => setManualZoom(Math.min(1.35, Number((activeScale + 0.12).toFixed(2))))}
              >
                <Plus size={12} />
              </button>
            </div>

            {renderFloatingPopover()}
          </div>
        ) : (
          /* 4-Stage Career Expansions / Full Page, Concise Non-Wordy Cards */
          <div className="panel-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
              {CAREER_EXPANSIONS.map((exp) => {
                const unlocked = research.unlockedExpansions.includes(exp.id);
                const reqNode = exp.requiredResearchNodeId
                  ? RESEARCH_NODE_MAP[exp.requiredResearchNodeId]
                  : null;
                const compProg = reqNode ? getResearchComponentProgress(game, reqNode.id) : null;
                return (
                  <div
                    key={exp.id}
                    className="game-card"
                    style={{
                      borderColor: unlocked ? 'var(--emerald)' : 'var(--rule-soft)',
                      background: unlocked ? 'rgba(22, 163, 74, 0.05)' : undefined,
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span
                        className="badge-tag mono"
                        style={{
                          background: unlocked ? 'var(--emerald)' : 'var(--cobalt-soft)',
                          color: unlocked ? '#fff' : 'var(--cobalt)',
                        }}
                      >
                        TAHAP #{exp.order}
                      </span>
                      <span
                        className="badge-tag mono"
                        style={{
                          background: unlocked ? '#dcfce7' : '#f1f5f9',
                          color: unlocked ? '#15803d' : '#64748b',
                          fontSize: 9.5,
                        }}
                      >
                        {unlocked ? 'AKTIF' : 'TERKUNCI'}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 900, color: 'var(--ink)' }}>
                        {exp.order === 1 ? (
                          <TrainFront size={15} color="var(--cobalt)" />
                        ) : (
                          <Layers size={15} color="var(--cobalt)" />
                        )}
                        <span>{exp.shortTitle}</span>
                      </div>
                      <InfoGuideButton topic="rd" />
                    </div>

                    {reqNode && !unlocked && (
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                        Syarat: {reqNode.title} · Komp {compProg?.done ?? 0}/{compProg?.total ?? 0}
                      </div>
                    )}

                    {!unlocked && exp.requiredResearchNodeId && (
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ marginTop: 'auto', padding: '7px 10px', fontSize: 10.5 }}
                        onClick={() => {
                          sfx.click();
                          setTab('tree');
                          setPinned({ id: exp.requiredResearchNodeId!, rect: null });
                        }}
                      >
                        <FlaskConical size={12} /> Buka di Pohon Riset
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
