import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box, CheckCircle2, FlaskConical, X } from 'lucide-react';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../sim/javaData';
import { NON_KRL_VARIANT_BY_ID } from '../three3d/rollingStockCatalog';
import {
  canFulfillResearchComponent,
  canUnlockResearchNode,
  getResearchComponentProgress,
  RESEARCH_NODE_MAP,
  type ResearchComponentArt,
  type ResearchNodeDef,
} from '../sim/researchTree';
import type { GameState } from '../sim/types';
import { assetUrl } from '../utils/assetUrl';
import { getCustomPartForResearchComponent } from '../sim/carriageCustomization';
import {
  BogieIllustrationSvg,
  FacilityIllustrationSvg,
  SeatFloorplanSvg,
} from './CoachPartIllustrations';
import { formatRupiahCompact } from './format';
import { PriceTag } from './PriceTag';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';

const ROLLING_ART: ResearchComponentArt[] = ['cab', 'bogie', 'body', 'seats', 'hvac', 'brake', 'galley', 'traction', 'glass'];
const INFRA_ART: ResearchComponentArt[] = ['platform', 'signal', 'double-track', 'turnout', 'catenary', 'workshop', 'concourse', 'dispatch', 'interchange'];
const ROLLING_ATLAS = assetUrl('assets/research/rolling-stock-atlas.webp');
const INFRA_ATLAS = assetUrl('assets/research/infrastructure-atlas.webp');

export function ResearchComponentThumbnail({ art }: { art: ResearchComponentArt }) {
  const infraIndex = INFRA_ART.indexOf(art);
  const index = infraIndex >= 0 ? infraIndex : ROLLING_ART.indexOf(art);
  return (
    <span className="rd-component-art" aria-hidden="true" style={{
      backgroundImage: `url('${infraIndex >= 0 ? INFRA_ATLAS : ROLLING_ATLAS}')`,
      backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%`,
    }} />
  );
}

type DetailAnchor = Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>;
type CardPlacement = { left: number; top: number; bridge?: { left: number; top: number; width: number; height: number } };

export function getResearchDetailPosition(
  anchor: DetailAnchor | null,
  card: { width: number; height: number },
  viewport: { width: number; height: number }
): { left: number; top: number } {
  const inset = 12;
  const gap = 8;
  const maxLeft = Math.max(inset, viewport.width - card.width - inset);
  const maxTop = Math.max(inset, viewport.height - card.height - inset);
  const center = (viewport.width - card.width) / 2;
  let left = center;
  let top = (viewport.height - card.height) / 2;

  if (viewport.width < 580) {
    top = maxTop;
  } else if (anchor) {
    if (anchor.right + gap <= maxLeft) {
      left = anchor.right + gap;
      top = anchor.top;
    } else if (anchor.left - gap - card.width >= inset) {
      left = anchor.left - gap - card.width;
      top = anchor.top;
    } else {
      left = (anchor.right + anchor.left - card.width) / 2;
      top = anchor.bottom + gap <= maxTop ? anchor.bottom + gap : anchor.top - card.height - gap;
    }
  }

  return {
    left: Math.round(Math.max(inset, Math.min(maxLeft, left))),
    top: Math.round(Math.max(inset, Math.min(maxTop, top))),
  };
}

export function ResearchDetailCard({
  game, node, unlockedNodes, anchor, pinned, focusOnOpen,
  onEnter, onLeave, onClose, onOpenNode, onFulfill, onUnlock, onInspect3D,
}: {
  game: GameState;
  node: ResearchNodeDef;
  unlockedNodes: ReadonlySet<string>;
  anchor: HTMLElement | null;
  pinned: boolean;
  focusOnOpen: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onClose: () => void;
  onOpenNode: (id: string) => void;
  onFulfill: (id: string, componentId: string) => void;
  onUnlock: (id: string) => void;
  onInspect3D?: (variantId: string) => void;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const [position, setPosition] = useState<CardPlacement | null>(null);
  const active = unlockedNodes.has(node.id);
  const progress = getResearchComponentProgress(game, node.id);
  const unlock = canUnlockResearchNode(game, node.id);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const place = () => {
      const anchorRect = anchor?.getBoundingClientRect() ?? null;
      const cardRect = card.getBoundingClientRect();
      const dockEl = document.querySelector<HTMLElement>('.hud-bottom-dock');
      const dockRect = dockEl?.getBoundingClientRect();
      const viewportHeight =
        dockRect && dockRect.top > 240
          ? Math.min(document.documentElement.clientHeight, Math.floor(dockRect.top))
          : document.documentElement.clientHeight;
      const stageEl = anchor?.closest<HTMLElement>('.rd-stage-viewport');
      const stageRect = stageEl?.getBoundingClientRect() ?? null;
      const effectiveAnchor =
        anchorRect && stageRect
          ? anchorRect.right < stageRect.left ||
            anchorRect.left > stageRect.right ||
            anchorRect.bottom < stageRect.top ||
            anchorRect.top > stageRect.bottom
            ? null
            : anchorRect
          : anchorRect;
      const next: CardPlacement = getResearchDetailPosition(effectiveAnchor, cardRect, {
        width: document.documentElement.clientWidth,
        height: viewportHeight,
      });
      if (effectiveAnchor && !pinned) {
        const cardRight = next.left + cardRect.width;
        const bridgeLeft = cardRight <= effectiveAnchor.left ? cardRight : effectiveAnchor.right;
        const bridgeRight = cardRight <= effectiveAnchor.left ? effectiveAnchor.left : next.left;
        const top = Math.max(effectiveAnchor.top, next.top);
        const bottom = Math.min(effectiveAnchor.bottom, next.top + cardRect.height);
        const width = bridgeRight - bridgeLeft;
        if (width > 0 && width <= 10 && bottom > top) {
          next.bridge = { left: bridgeLeft, top, width, height: bottom - top };
        }
      }
      setPosition((current) => {
        if (!current || current.left !== next.left || current.top !== next.top) return next;
        const before = current.bridge;
        const after = next.bridge;
        if (!before || !after) return before === after ? current : next;
        return before.left === after.left && before.top === after.top && before.width === after.width &&
          before.height === after.height ? current : next;
      });
    };
    place();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    resize?.observe(card);
    if (anchor) resize?.observe(anchor);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      resize?.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, node.id, pinned]);

  const positioned = position !== null;
  useLayoutEffect(() => {
    if (focusOnOpen && positioned) cardRef.current?.focus({ preventScroll: true });
  }, [focusOnOpen, positioned]);

  const content = (
    <>
    {position?.bridge && (
      <span className="rd-hover-bridge" style={position.bridge} aria-hidden="true" onPointerEnter={onEnter} onPointerLeave={onLeave} />
    )}
    <section
      ref={cardRef}
      id="research-detail"
      tabIndex={-1}
      className={`rd-floating-popover${pinned ? '' : ' is-preview'}`}
      style={position ? { left: position.left, top: position.top } : { left: 12, top: 12, visibility: 'hidden' }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      role="dialog"
      aria-labelledby="research-detail-title"
    >
      <header className="rd-detail-header">
        <div>
          <div className="rd-detail-eyebrow">Tier {node.tier} · {node.eraLabel}</div>
          <h2 id="research-detail-title">{node.title}</h2>
        </div>
        <button type="button" className="panel-close" aria-label="Tutup detail riset" onClick={onClose}><X size={17} /></button>
      </header>

      <div className="rd-detail-body">
        <p className="rd-detail-summary">{node.shortDesc}</p>
        {(node.projectDiscount || node.bonusLabel) && (
          <p className="rd-detail-benefit">
            {node.projectDiscount ? `Biaya proyek −${node.projectDiscount.percent}%` : node.bonusLabel}
          </p>
        )}

        {node.prereqIds.length > 0 && (
          <div className="rd-detail-section">
            <h3>Prasyarat</h3>
            <div className="rd-prereq-list">
              {node.prereqIds.map((id) => (
                <button key={id} type="button" className="game-btn" onClick={() => onOpenNode(id)}>
                  <span className={`rd-prereq-pill${unlockedNodes.has(id) ? ' is-done' : ''}`}>
                    {unlockedNodes.has(id) ? 'Aktif' : 'Terkunci'}
                  </span>
                  {RESEARCH_NODE_MAP[id].title}
                </button>
              ))}
            </div>
          </div>
        )}

        {progress.total > 0 && (
          <div className="rd-detail-section">
            <h3>Komponen <span>{progress.done}/{progress.total}</span></h3>
            {progress.items.map(({ def, fulfilled }) => {
              const check = canFulfillResearchComponent(game, node.id, def.id);
              const customPart = getCustomPartForResearchComponent(def.id);
              return (
                <div key={def.id} className={`rd-comp-row${fulfilled ? ' done' : ''}`}>
                  {customPart?.kind === 'bogie' ? (
                    <BogieIllustrationSvg bogieId={customPart.spec.id} width={64} height={34} />
                  ) : customPart?.kind === 'seat' ? (
                    <SeatFloorplanSvg seatLayoutId={customPart.spec.id} width={72} height={34} />
                  ) : customPart?.kind === 'facility' ? (
                    <FacilityIllustrationSvg facilityId={customPart.spec.id} size={36} />
                  ) : (
                    def.art && <ResearchComponentThumbnail art={def.art} />
                  )}
                  <div className="rd-component-description">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {def.code}
                      {customPart && (
                        <span
                          className="badge-tag mono"
                          style={{
                            background: 'var(--cobalt-soft)',
                            color: 'var(--cobalt)',
                            fontSize: 8,
                            padding: '1px 4px',
                          }}
                        >
                          {customPart.kind === 'bogie'
                            ? 'Kustom Bogie'
                            : customPart.kind === 'seat'
                              ? 'Kustom Kursi'
                              : 'Kustom Fasilitas'}
                        </span>
                      )}
                    </span>
                    <strong>{def.name}</strong>
                    {!fulfilled && (
                      <div className="rd-price-pair">
                        <span className="rd-rp-pill mono">{def.rpCost} RP</span>
                        <PriceTag amount={def.cashCost} tone="cost" size="xs" />
                      </div>
                    )}
                  </div>
                  {fulfilled ? <CheckCircle2 size={18} aria-label="Siap" /> : (
                    <button
                      type="button"
                      className="game-btn primary"
                      disabled={!check.ok}
                      title={check.reason ?? `Penuhi ${def.name}`}
                      aria-label={`Penuhi ${def.name}, ${def.rpCost} RP / ${formatRupiahCompact(def.cashCost)}`}
                      onClick={() => onFulfill(node.id, def.id)}
                    >Penuhi</button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(node.unlocksLocos?.length || node.unlocksCarriages?.length || node.unlocksSpecialUnits?.length) ? (
          <div className="rd-detail-section">
            <h3>Membuka Sarana</h3>
            {(['loco', 'coach', 'special'] as const).flatMap((kind) => (
              ((kind === 'loco'
                ? node.unlocksLocos
                : kind === 'coach'
                  ? node.unlocksCarriages
                  : node.unlocksSpecialUnits) ?? []
              ).map((id) => {
                const spec =
                  kind === 'loco'
                    ? LOCO_CATALOG[id]
                    : kind === 'coach'
                      ? CARRIAGE_CATALOG[id]
                      : MAINTENANCE_RESCUE_CATALOG[id];
                const canInspect = Boolean(onInspect3D && NON_KRL_VARIANT_BY_ID[id]);
                return spec ? (
                  <div key={id} className="rd-unlock-preview-chip" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div><RealTrainUnitSvg kind={kind} specId={id} livery="modern" view="side-card" hideBadge /></div>
                      <strong>{spec.code}</strong>
                    </div>
                    {canInspect && (
                      <button
                        type="button"
                        className="game-btn"
                        style={{ fontSize: 10, padding: '3px 7px' }}
                        title={`Inspeksi 3D ${spec.code}`}
                        onClick={() => onInspect3D?.(id)}
                      >
                        <Box size={11} /> 3D
                      </button>
                    )}
                  </div>
                ) : null;
              })
            ))}
          </div>
        ) : null}
      </div>

      <footer className="rd-detail-footer">
        {active ? <strong className="rd-detail-active"><CheckCircle2 size={15} /> Riset Aktif</strong> : (
          <>
            <div>
              <div className="rd-price-pair">
                <span className="rd-rp-pill mono">{node.rpCost} RP</span>
                <PriceTag amount={node.cashCost} tone="cost" size="sm" />
              </div>
              {unlock.reason && <small>{unlock.reason}</small>}
            </div>
            <button type="button" className="game-btn primary" disabled={!unlock.ok} onClick={() => onUnlock(node.id)}>
              <FlaskConical size={14} /> Buka Riset
            </button>
          </>
        )}
      </footer>
    </section>
    </>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
