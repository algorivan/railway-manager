import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Layers,
  Lock,
  Sparkles,
  TrainFront,
  X,
  Zap,
} from 'lucide-react';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import {
  CAREER_EXPANSIONS,
  RESEARCH_NODE_MAP,
  RESEARCH_TREE_NODES,
  canUnlockResearchNode,
  getResearchState,
  type ResearchNodeDef,
} from '../sim/researchTree';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';

const NODE_W = 178;
const NODE_H = 82;
const COL_GAP = 54;
const ROW_GAP = 22;
const PAD_X = 24;
const PAD_Y = 22;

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

export function ResearchPanel() {
  const game = useGameStore((s) => s.game);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const unlockResearchNode = useGameStore((s) => s.unlockResearchNode);
  const fundResearchGrant = useGameStore((s) => s.fundResearchGrant);

  const [tab, setTab] = useState<'tree' | 'expansions'>('tree');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('rd_exec_gen1');

  const research = getResearchState(game);
  const unlockedSet = useMemo(() => new Set(research.unlockedNodeIds), [research.unlockedNodeIds]);

  const selectedNode = RESEARCH_NODE_MAP[selectedNodeId] ?? RESEARCH_TREE_NODES[0];
  const unlockCheck = game ? canUnlockResearchNode(game, selectedNode.id) : { ok: false, missingPrereqs: [] };
  const isSelectedUnlocked = unlockedSet.has(selectedNode.id);

  if (!game) return null;

  const canvasW = PAD_X * 2 + 6 * NODE_W + 5 * COL_GAP;
  const canvasH = PAD_Y * 2 + 4 * NODE_H + 3 * ROW_GAP;

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel wide-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <FlaskConical size={16} />
            <span>Research &amp; Development (R&amp;D) &amp; Ekspansi</span>
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-tabs">
          <button
            type="button"
            className={`tab-btn ${tab === 'tree' ? 'active' : ''}`}
            onClick={() => setTab('tree')}
          >
            Pohon Riset ({research.unlockedNodeIds.length}/{RESEARCH_TREE_NODES.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'expansions' ? 'active' : ''}`}
            onClick={() => setTab('expansions')}
          >
            Ekspansi Karir ({research.unlockedExpansions.length}/{CAREER_EXPANSIONS.length})
          </button>
        </div>

        <div className="panel-body">
          {/* Top Science & R&D Funding Bar */}
          <div
            className="game-card highlight"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--muted)' }}>
                  POIN RISET (RP)
                </div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 900, color: '#7c3aed' }}>
                  {Math.floor(research.researchPoints)} RP
                </div>
              </div>
              <div>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--muted)' }}>
                  KAS PERUSAHAAN
                </div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: 'var(--emerald)' }}>
                  {formatRupiahCompact(game.cash)}
                </div>
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--muted)', maxWidth: 290, lineHeight: 1.3 }}>
                RP diperoleh otomatis dari trip selesai (+4–6 RP), tutup buku harian (+12 RP), &amp; klaim misi (+25 RP).
              </div>
            </div>

            <button
              type="button"
              className="game-btn primary"
              style={{ padding: '7px 12px', fontSize: 11 }}
              disabled={game.cash < 2_000_000_000}
              onClick={fundResearchGrant}
            >
              <Sparkles size={13} /> Danai Litbang (+20 RP · Rp 2 M)
            </button>
          </div>

          {tab === 'tree' ? (
            <>
              {/* KSP-Style Visual Tech Tree Canvas */}
              <div className="rd-tree-scroll">
                <div className="rd-tree-canvas" style={{ width: canvasW, height: canvasH }}>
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
                            strokeWidth={dstUnlocked ? 2.6 : parentUnlocked ? 2.2 : 1.6}
                            strokeDasharray={parentUnlocked ? undefined : '5 4'}
                          />
                        );
                      });
                    })}
                  </svg>

                  {/* Nodes */}
                  {RESEARCH_TREE_NODES.map((node) => {
                    const pos = getNodePos(node);
                    const unlocked = unlockedSet.has(node.id);
                    const prereqsMet = node.prereqIds.every((pid) => unlockedSet.has(pid));
                    const isSelected = selectedNode.id === node.id;
                    const accent = BRANCH_COLORS[node.branch];

                    return (
                      <button
                        key={node.id}
                        type="button"
                        className={`rd-node-card ${unlocked ? 'unlocked' : prereqsMet ? 'available' : 'locked'} ${isSelected ? 'selected' : ''}`}
                        style={{
                          left: pos.x,
                          top: pos.y + 12,
                          width: NODE_W,
                          height: NODE_H,
                          borderTop: `3.5px solid ${unlocked ? '#16a34a' : accent}`,
                        }}
                        onClick={() => setSelectedNodeId(node.id)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 4 }}>
                          <span className="mono" style={{ fontSize: 8.5, fontWeight: 800, color: unlocked ? '#15803d' : accent }}>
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
                        <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--ink)', textAlign: 'left', lineHeight: 1.2 }}>
                          {node.title}
                        </div>
                        <div className="mono" style={{ fontSize: 8.5, color: 'var(--muted)', marginTop: 'auto' }}>
                          {unlocked
                            ? '✓ Terbuka'
                            : node.cashCost > 0
                              ? `${node.rpCost} RP · ${formatRupiahCompact(node.cashCost)}`
                              : 'Gratis'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Node Detailed Inspector + Rolling Stock Sprite Preview */}
              <div className="game-card" style={{ borderColor: 'var(--cobalt)', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge-tag mono" style={{ background: BRANCH_COLORS[selectedNode.branch], color: '#fff', fontSize: 9 }}>
                        TIER {selectedNode.tier} · {selectedNode.eraLabel}
                      </span>
                      {isSelectedUnlocked && (
                        <span className="badge-tag" style={{ background: 'var(--emerald)', color: '#fff', fontSize: 9 }}>
                          ✓ SUDAH DIRISET
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--ink)', marginTop: 4 }}>
                      {selectedNode.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2, lineHeight: 1.4 }}>
                      {selectedNode.shortDesc}
                    </div>
                    {selectedNode.prereqIds.length > 0 && (
                      <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 5 }}>
                        Prasyarat:{' '}
                        {selectedNode.prereqIds.map((pid) => {
                          const p = RESEARCH_NODE_MAP[pid];
                          const ok = unlockedSet.has(pid);
                          return (
                            <span
                              key={pid}
                              style={{
                                marginRight: 6,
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
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                    <div className="mono" style={{ fontSize: 12, fontWeight: 800, color: '#7c3aed' }}>
                      {selectedNode.rpCost} RP · {formatRupiahCompact(selectedNode.cashCost)}
                    </div>
                    <button
                      type="button"
                      className={`game-btn ${isSelectedUnlocked ? 'success' : 'primary'}`}
                      style={{ padding: '8px 14px', fontSize: 11.5 }}
                      disabled={isSelectedUnlocked || !unlockCheck.ok}
                      onClick={() => unlockResearchNode(selectedNode.id)}
                    >
                      {isSelectedUnlocked ? (
                        <>
                          <CheckCircle2 size={13} /> Teknologi Aktif
                        </>
                      ) : (
                        <>
                          <Zap size={13} /> Mulai Riset &amp; Buka
                        </>
                      )}
                    </button>
                    {!isSelectedUnlocked && unlockCheck.reason && (
                      <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--vermilion)', textAlign: 'right' }}>
                        {unlockCheck.reason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Unlocked Rolling Stock Visual Preview */}
                {((selectedNode.unlocksLocos?.length ?? 0) > 0 ||
                  (selectedNode.unlocksCarriages?.length ?? 0) > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 6, borderTop: '1px solid var(--rule-soft)' }}>
                    {selectedNode.unlocksLocos?.map((lid) => {
                      const l = LOCO_CATALOG[lid];
                      if (!l) return null;
                      return (
                        <div key={lid} className="rd-unlock-preview-chip">
                          <div style={{ width: 110, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <RealTrainUnitSvg kind="loco" specId={lid} livery="modern" compact hideBadge />
                          </div>
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 800 }}>{l.code}</div>
                            <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                              {l.maxSpeedKmh} km/j · {l.maxCarriages} gerbong
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {selectedNode.unlocksCarriages?.map((cid) => {
                      const c = CARRIAGE_CATALOG[cid];
                      if (!c) return null;
                      return (
                        <div key={cid} className="rd-unlock-preview-chip">
                          <div style={{ width: 150, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <RealTrainUnitSvg kind="coach" specId={cid} livery="modern" compact hideBadge />
                          </div>
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 800 }}>
                              {c.code} · {c.name}
                            </div>
                            <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                              {c.seats > 0 ? `${c.seats} kursi · Nyaman ${c.comfort}` : c.description}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* 4-Stage Career Expansions Roadmap */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
              {CAREER_EXPANSIONS.map((exp) => {
                const unlocked = research.unlockedExpansions.includes(exp.id);
                return (
                  <div
                    key={exp.id}
                    className="game-card"
                    style={{
                      borderColor: unlocked ? 'var(--emerald)' : 'var(--rule-soft)',
                      background: unlocked ? 'rgba(22, 163, 74, 0.05)' : undefined,
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span className="badge-tag mono" style={{ background: unlocked ? 'var(--emerald)' : 'var(--cobalt-soft)', color: unlocked ? '#fff' : 'var(--cobalt)' }}>
                        EKSPANSI #{exp.order}
                      </span>
                      <span
                        className="badge-tag"
                        style={{
                          background: unlocked ? '#dcfce7' : '#f1f5f9',
                          color: unlocked ? '#15803d' : '#64748b',
                          fontSize: 9.5,
                        }}
                      >
                        {unlocked ? '✓ TERBUKA' : '🔒 TERKUNCI'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 900, color: 'var(--ink)' }}>
                      {exp.order === 1 ? <TrainFront size={15} color="var(--cobalt)" /> : <Layers size={15} color="var(--cobalt)" />}
                      <span>{exp.title}</span>
                    </div>

                    <div style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.4 }}>
                      {exp.subtitle}
                    </div>

                    <ul style={{ margin: 0, paddingLeft: 16, fontSize: 10.5, color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {exp.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>

                    {!unlocked && exp.requiredResearchNodeId && (
                      <button
                        type="button"
                        className="game-btn primary"
                        style={{ marginTop: 'auto', padding: '7px 10px', fontSize: 10.5 }}
                        onClick={() => {
                          setSelectedNodeId(exp.requiredResearchNodeId!);
                          setTab('tree');
                        }}
                      >
                        <FlaskConical size={12} /> Lihat di Pohon Riset
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
