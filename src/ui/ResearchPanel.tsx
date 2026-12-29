import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Box, CheckCircle2, Lock, Maximize2, Minus, Plus, Sparkles, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { isCampaignFeatureOpen } from '../sim/campaign';
import {
  getMissingResearch,
  CAREER_EXPANSIONS,
  RESEARCH_NODE_MAP,
  RESEARCH_TREE_NODES,
  getResearchComponentProgress,
  getResearchPath,
  getResearchState,
  getResearchTreeGroup,
  isResearchHeldByChapter,
  type ResearchNodeDef,
} from '../sim/researchTree';
import { WEST_RESEARCH_ID } from '../sim/javaLink';
import { getTutorialResearchRequirements } from '../sim/tutorialDialogue';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import { PriceTag } from './PriceTag';
import { InfoGuideButton } from './GuidebookPanel';
import { ResearchComponentThumbnail, ResearchDetailCard } from './ResearchDetailCard';

const RollingStockPreviewModal = lazy(() =>
  import('../three3d/RollingStockPreviewModal').then((m) => ({
    default: m.RollingStockPreviewModal,
  }))
);

const NODE_WIDTH = 208;
const NODE_HEIGHT = 108;
const COLUMN_GAP = 52;
const ROW_GAP = 24;
const PADDING_X = 24;
const PADDING_TOP = 44;
const HOVER_EXIT_MS = 240;
const MIN_FIT = 0.64;

type ResearchTab = 'rolling_stock' | 'infrastructure' | 'expansions';

const BRANCH_COLORS: Record<ResearchNodeDef['branch'], string> = {
  traction: '#0369a1',
  coach_eco: '#0f766e',
  coach_exec: '#1e3a8a',
  hospitality: '#9a3412',
  infrastructure: '#075985',
  expansion: '#6d28d9',
};

const STOCK_NODES = RESEARCH_TREE_NODES.filter((node) => getResearchTreeGroup(node) === 'rolling_stock');
const INFRA_NODES = RESEARCH_TREE_NODES.filter((node) => getResearchTreeGroup(node) === 'infrastructure');

function nodePosition(node: ResearchNodeDef) {
  return {
    x: PADDING_X + node.tier * (NODE_WIDTH + COLUMN_GAP),
    y: PADDING_TOP + node.row * (NODE_HEIGHT + ROW_GAP),
  };
}

interface DetailSelection {
  id: string;
  anchor: HTMLElement | null;
  pinned: boolean;
  focus: boolean;
}

function CareerExpansionCards({
  game, unlockedNodes, onOpenNode,
}: {
  game: GameState;
  unlockedNodes: ReadonlySet<string>;
  onOpenNode: (id: string) => void;
}) {
  const research = getResearchState(game);

  return (
    <div className="panel-body rd-expansion-body">
      <div className="rd-expansion-grid">
        {CAREER_EXPANSIONS.map((expansion) => {
          const active = research.unlockedExpansions.includes(expansion.id);
          const path = expansion.requiredResearchNodeId ? getResearchPath(expansion.requiredResearchNodeId) : [];
          const next = path.find((node) => !unlockedNodes.has(node.id));
          const remaining = path.reduce((total, node) => {
            if (unlockedNodes.has(node.id)) return total;
            const parts = getResearchComponentProgress(game, node.id).items.filter((item) => !item.fulfilled);
            return {
              rp: total.rp + node.rpCost + parts.reduce((sum, part) => sum + part.def.rpCost, 0),
              cash: total.cash + node.cashCost + parts.reduce((sum, part) => sum + part.def.cashCost, 0),
            };
          }, { rp: 0, cash: 0 });

          return (
            <article key={expansion.id} className={`game-card rd-expansion-card${active ? ' is-active' : ''}`}>
              <header>
                <h2>{expansion.shortTitle}</h2>
                <span className="rd-expansion-status">{active ? 'Aktif' : 'Terkunci'}</span>
              </header>
              {!active && next && <small className="rd-price-pair">Sisa <span className="rd-rp-pill">{remaining.rp} RP</span> <PriceTag amount={remaining.cash} total tone="cost" size="xs" /></small>}
              <details>
                <summary>Jalur riset dan hasil</summary>
                <p>{expansion.subtitle}</p>
                {path.length > 0 && (
                  <ol className="rd-expansion-path">
                    {path.map((node) => (
                      <li key={node.id}>
                        <button type="button" className="game-btn" onClick={() => onOpenNode(node.id)}>
                          {node.title}
                          <span>{unlockedNodes.has(node.id) ? 'Aktif' : 'Terkunci'}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
                <ul>{expansion.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
              </details>
              {!active && next && (
                <button type="button" className="game-btn primary" onClick={() => onOpenNode(next.id)}>
                  Riset Berikutnya <ArrowUpRight size={14} />
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

/** Riset yang diminta misi; sorotannya mulai dari syarat pertama yang belum ada */
const GUIDED_RESEARCH: Partial<Record<string, string>> = {
  exec_research: 'rd_exec_gen1',
  new_traction: 'rd_loco_aero',
  west_end: WEST_RESEARCH_ID,
};

function getGuidedResearch(game: GameState): ResearchNodeDef | undefined {
  const nodeId = GUIDED_RESEARCH[game.campaign?.goalId ?? ''];
  return nodeId ? getMissingResearch(game, nodeId)[0] : undefined;
}

export function ResearchPanel() {
  const game = usePacedGame();
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const fulfillResearchComponent = useGameStore((s) => s.fulfillResearchComponent);
  const unlockResearchNode = useGameStore((s) => s.unlockResearchNode);
  const fundResearchGrant = useGameStore((s) => s.fundResearchGrant);
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);

  // Riset yang diminta misi bisa berada di tab lain
  const [tab, setTab] = useState<ResearchTab>(() => {
    const next = game && getGuidedResearch(game);
    return next ? getResearchTreeGroup(next) : 'rolling_stock';
  });
  const [detail, setDetail] = useState<DetailSelection | null>(null);
  const [previewVariantId, setPreviewVariantId] = useState<string | null>(null);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    moved: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);

  const research = getResearchState(game);
  const unlockedNodes = new Set(research.unlockedNodeIds);
  const nodes = tab === 'infrastructure' ? INFRA_NODES : STOCK_NODES;
  const columns = Math.max(...nodes.map((node) => node.tier)) + 1;
  const rows = Math.max(...nodes.map((node) => node.row)) + 1;
  const canvasWidth = 2 * PADDING_X + columns * NODE_WIDTH + (columns - 1) * COLUMN_GAP;
  const canvasHeight = PADDING_TOP + rows * NODE_HEIGHT + (rows - 1) * ROW_GAP + 24;
  const zoom = manualZoom ?? fitScale;
  const activeNode = detail ? RESEARCH_NODE_MAP[detail.id] : undefined;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => {
      const availableWidth = Math.max(0, viewport.clientWidth - 20);
      const availableHeight = Math.max(0, viewport.clientHeight - 24);
      const scale = Math.max(MIN_FIT, Math.min(1.1, availableWidth / canvasWidth, availableHeight / canvasHeight));
      setFitScale(Math.round(scale * 1000) / 1000);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [canvasWidth, canvasHeight, tab]);

  useLayoutEffect(() => {
    if (!detail?.pinned || detail.anchor) return;
    const anchor = viewportRef.current?.querySelector<HTMLElement>(`[data-research-node="${detail.id}"]`);
    if (!anchor) return;
    anchor.scrollIntoView({ block: 'nearest', inline: 'center' });
    setDetail({ ...detail, anchor });
  }, [detail, tab]);

  useEffect(() => () => {
    if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
  }, []);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!detail) {
        setActivePanel(null);
        return;
      }
      detail.anchor?.focus({ preventScroll: true });
      setDetail(null);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [detail, setActivePanel]);

  if (!game) return null;

  const tutorialRequirements = getTutorialResearchRequirements(game);
  const treeNodeIds = new Set(nodes.map((node) => node.id));

  const cancelHoverExit = () => {
    if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  };

  const closeDetail = () => {
    cancelHoverExit();
    if (document.activeElement?.closest('#research-detail')) detail?.anchor?.focus({ preventScroll: true });
    setDetail(null);
  };

  const scheduleHoverExit = () => {
    cancelHoverExit();
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = null;
      setDetail((current) => current?.pinned ? current : null);
    }, HOVER_EXIT_MS);
  };

  const jumpToNode = (id: string) => {
    const node = RESEARCH_NODE_MAP[id];
    if (!node) return;
    cancelHoverExit();
    setTab(getResearchTreeGroup(node));
    setManualZoom(null);
    setDetail({ id, anchor: null, pinned: true, focus: true });
  };

  const selectTab = (next: ResearchTab) => {
    sfx.click();
    closeDetail();
    setManualZoom(null);
    setTab(next);
  };

  const handleStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // Allow smooth click-and-drag panning with mouse/pen (touch already supports native 2D scroll)
    if (event.pointerType === 'touch') return;
    if (event.button !== 0) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    panStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: viewport.scrollLeft,
      startScrollTop: viewport.scrollTop,
      moved: false,
    };
  };

  const handleStagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const viewport = viewportRef.current;
    if (!pan || !viewport || pan.pointerId !== event.pointerId) return;
    const dx = event.clientX - pan.startX;
    const dy = event.clientY - pan.startY;
    if (!pan.moved && Math.hypot(dx, dy) >= 5) {
      pan.moved = true;
      setIsPanning(true);
      try {
        viewport.setPointerCapture(event.pointerId);
      } catch {
        // ignore if pointer capture is unsupported
      }
    }
    if (pan.moved) {
      event.preventDefault();
      viewport.scrollLeft = pan.startScrollLeft - dx;
      viewport.scrollTop = pan.startScrollTop - dy;
    }
  };

  const endStagePan = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    const wasDrag = pan.moved;
    panStateRef.current = null;
    if (wasDrag) {
      suppressClickUntilRef.current = performance.now() + 120;
      setIsPanning(false);
      try {
        viewportRef.current?.releasePointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleStageWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.1 : -0.1;
    setManualZoom(Math.round(Math.max(0.5, Math.min(1.4, zoom + delta)) * 100) / 100);
  };

  const researchOpen = isCampaignFeatureOpen(game, 'research');
  // Riset termurah yang prasyaratnya sudah terpenuhi, untuk sorotan panduan
  const cheapestNodeId = nodes
    .filter((node) => !unlockedNodes.has(node.id) && node.prereqIds.every((id) => unlockedNodes.has(id)))
    .sort((a, b) => a.rpCost - b.rpCost)[0]?.id;
  const suggestedNodeId = getGuidedResearch(game)?.id ?? cheapestNodeId;

  return (
    <div className="fullpage-workspace rd-workspace" role="region" aria-label="Halaman Research and Development">
      <div className="fullpage-panel">
        <header className="panel-header">
          <div className="panel-title">
            <button type="button" className="fullpage-back-btn" onClick={() => setActivePanel(null)}>
              <ArrowLeft size={15} /> Peta
            </button>
            <span>Research &amp; Development</span>
            <InfoGuideButton topic="rd" />
          </div>
          <button type="button" className="panel-close" aria-label="Tutup R&D" onClick={() => setActivePanel(null)}><X size={17} /></button>
        </header>

        <nav className="panel-tabs rd-tabs" aria-label="Navigasi R&D">
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>KRL</button>
          {([
            ['rolling_stock', 'Sarana', STOCK_NODES],
            ['infrastructure', 'Prasarana', INFRA_NODES],
          ] as const).map(([id, label, items]) => (
            <button key={id} type="button" className={`tab-btn${tab === id ? ' active' : ''}`} aria-pressed={tab === id} onClick={() => selectTab(id)}>
              {label} <span>{items.filter((node) => unlockedNodes.has(node.id)).length}/{items.length}</span>
            </button>
          ))}
          <button type="button" className={`tab-btn${tab === 'expansions' ? ' active' : ''}`} aria-pressed={tab === 'expansions'} onClick={() => selectTab('expansions')}>
            Career Expansion <span>{research.unlockedExpansions.length}/{CAREER_EXPANSIONS.length}</span>
          </button>
        </nav>

        <div className="rd-workspace-bar">
          <div className="rd-metrics">
            <span><strong>{Math.floor(research.researchPoints)}</strong> RP</span>
            <PriceTag amount={game.cash} prefix="Kas" total size="sm" />
            <button type="button" className="game-btn primary" disabled={!researchOpen || game.cash < 2_000_000_000} onClick={fundResearchGrant}>
              <Sparkles size={13} /> +20 RP <PriceTag amount={2_000_000_000} size="xs" />
            </button>
            <button
              type="button"
              className="game-btn"
              onClick={() => {
                sfx.click();
                setPreviewVariantId('K3_STD');
              }}
            >
              <Box size={13} /> Inspeksi 3D
            </button>
          </div>
          {tab !== 'expansions' && (
            <div className="rd-zoom-controls" aria-label="Ukuran pohon riset">
              <button type="button" className="game-btn" aria-label="Perkecil pohon" disabled={zoom <= 0.5} onClick={() => {
                setManualZoom(Math.max(0.5, zoom - 0.12));
              }}><Minus size={14} /></button>
              <button type="button" className="game-btn" onClick={() => {
                setManualZoom(null);
              }}><Maximize2 size={13} /> Fit {Math.round(zoom * 100)}%</button>
              <button type="button" className="game-btn" aria-label="Perbesar pohon" disabled={zoom >= 1.4} onClick={() => {
                setManualZoom(Math.min(1.4, zoom + 0.12));
              }}><Plus size={14} /></button>
            </div>
          )}
        </div>

        {!researchOpen && (
          <p className="feature-locked rd-locked-note">
            <Lock size={16} aria-hidden="true" /> Riset terbuka di Chapter 2.
          </p>
        )}

        {game.tutorialStep === 9 && (
          <div className="rd-workspace-bar" aria-label="Persiapan Rangkaian Kontrak">
            {tutorialRequirements.length ? (
              <>
                <strong>Sarana wajib dari R&amp;D</strong>
                <div className="rd-tutorial-actions">
                  {tutorialRequirements.map((node) => (
                    <button key={node.id} type="button" className="game-btn" onClick={() => jumpToNode(node.id)}>{node.title}</button>
                  ))}
                </div>
              </>
            ) : (
              <button type="button" className="game-btn primary" onClick={() => openFleetAssembly()}>Buka Armada / Rakit</button>
            )}
          </div>
        )}

        {tab === 'expansions' ? <CareerExpansionCards game={game} unlockedNodes={unlockedNodes} onOpenNode={jumpToNode} /> : (
          <div
            key={tab}
            ref={viewportRef}
            className={`rd-stage-viewport${isPanning ? ' is-panning' : ''}`}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={endStagePan}
            onPointerCancel={endStagePan}
            onWheel={handleStageWheel}
            onClick={() => {
              if (performance.now() < suppressClickUntilRef.current) return;
              closeDetail();
            }}
          >
            <div className="rd-stage-inner">
              <div className="rd-scaled-canvas" style={{ width: canvasWidth * zoom, height: canvasHeight * zoom }}>
                <div className="rd-tree-canvas" style={{ width: canvasWidth, height: canvasHeight, transform: `scale(${zoom})` }}>
                  {Array.from({ length: columns }, (_, tier) => (
                    <div key={tier} className="rd-tier-label mono" style={{ left: PADDING_X + tier * (NODE_WIDTH + COLUMN_GAP), width: NODE_WIDTH }}>
                      Tier {tier}
                    </div>
                  ))}
                  <svg className="rd-tree-edges" width={canvasWidth} height={canvasHeight} aria-hidden="true">
                    {nodes.flatMap((node) => node.prereqIds.filter((id) => treeNodeIds.has(id)).map((id) => {
                      const from = nodePosition(RESEARCH_NODE_MAP[id]);
                      const to = nodePosition(node);
                      const x1 = from.x + NODE_WIDTH;
                      const y1 = from.y + NODE_HEIGHT / 2;
                      const y2 = to.y + NODE_HEIGHT / 2;
                      const mid = (x1 + to.x) / 2;
                      return <path key={`${id}/${node.id}`} d={`M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${to.x} ${y2}`}
                        fill="none" stroke={unlockedNodes.has(id) ? '#2782ae' : '#a4b4c2'}
                        strokeWidth={2} strokeDasharray={unlockedNodes.has(id) ? undefined : '6 5'} />;
                    }))}
                  </svg>
                  {nodes.map((node) => {
                    const { x, y } = nodePosition(node);
                    const active = unlockedNodes.has(node.id);
                    const ready = node.prereqIds.every((id) => unlockedNodes.has(id));
                    const progress = getResearchComponentProgress(game, node.id);
                    const selected = detail?.id === node.id;
                    const art = node.components?.[0]?.art ?? (node.branch === 'infrastructure' ? 'double-track' : 'cab');
                    return (
                      <button
                        key={node.id}
                        type="button"
                        data-research-node={node.id}
                        data-guide={node.id === suggestedNodeId ? 'research-node' : undefined}
                        aria-haspopup="dialog"
                        aria-expanded={selected}
                        aria-controls={selected ? 'research-detail' : undefined}
                        className={`rd-node-card ${active ? 'unlocked' : ready && !isResearchHeldByChapter(game, node) ? 'available' : 'locked'}${selected ? ' selected' : ''}`}
                        style={{ left: x, top: y, width: NODE_WIDTH, height: NODE_HEIGHT, borderTopColor: BRANCH_COLORS[node.branch] }}
                        onPointerEnter={(event) => {
                          if (event.pointerType !== 'mouse' || isPanning || panStateRef.current?.moved) return;
                          cancelHoverExit();
                          const anchor = event.currentTarget;
                          setDetail((current) => current?.pinned ? current : { id: node.id, anchor, pinned: false, focus: false });
                        }}
                        onPointerLeave={scheduleHoverExit}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (performance.now() < suppressClickUntilRef.current) return;
                          sfx.click();
                          cancelHoverExit();
                          const nextSelected = selected && detail.pinned ? null : { id: node.id, anchor: event.currentTarget, pinned: true, focus: event.detail === 0 };
                          setDetail(nextSelected);
                          if (nextSelected && viewportRef.current) {
                            const vp = viewportRef.current;
                            const vpRect = vp.getBoundingClientRect();
                            const btnRect = event.currentTarget.getBoundingClientRect();
                            // Gently nudge viewport if node sits too close to right/bottom edge so detail card has room
                            const roomRight = vpRect.right - btnRect.right;
                            const roomLeft = btnRect.left - vpRect.left;
                            if (roomRight < 440 && roomLeft < 440 && vpRect.width >= 600) {
                              vp.scrollBy({ left: Math.max(0, 220 - roomRight), behavior: 'smooth' });
                            }
                          }
                        }}
                      >
                        <span className="rd-node-meta">{node.eraLabel}{active ? <CheckCircle2 size={14} /> : ready && !isResearchHeldByChapter(game, node) ? null : <Lock size={13} />}</span>
                        <span className="rd-node-content">
                          <ResearchComponentThumbnail art={art} />
                          <strong>{node.title}</strong>
                        </span>
                        <span className="rd-node-cost mono">
                          {active ? 'Aktif' : `Komponen ${progress.done}/${progress.total}`}
                          {!active && <span>{node.rpCost} RP</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {activeNode && detail && (
        <ResearchDetailCard
          key={activeNode.id}
          game={game}
          node={activeNode}
          unlockedNodes={unlockedNodes}
          anchor={detail.anchor}
          pinned={detail.pinned}
          focusOnOpen={detail.focus}
          onEnter={cancelHoverExit}
          onLeave={scheduleHoverExit}
          onClose={closeDetail}
          onOpenNode={jumpToNode}
          onFulfill={fulfillResearchComponent}
          onUnlock={unlockResearchNode}
          onInspect3D={(variantId) => setPreviewVariantId(variantId)}
        />
      )}

      {previewVariantId && (
        <Suspense fallback={null}>
          <RollingStockPreviewModal
            initialVariantId={previewVariantId}
            game={game}
            onClose={() => setPreviewVariantId(null)}
            onJumpToResearchNode={jumpToNode}
          />
        </Suspense>
      )}
    </div>
  );
}
