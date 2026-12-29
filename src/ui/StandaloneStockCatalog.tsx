import { lazy, Suspense, useState } from 'react';
import { Box, Lock, Plus, Zap } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { isFreightCarriageSpec } from '../sim/freight';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import {
  isCarriageUnlockedByResearch,
  isLocoUnlockedByResearch,
} from '../sim/researchTree';
import type { GameState, LiveryStyle } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { NON_KRL_VARIANT_BY_ID } from '../three3d/rollingStockCatalog';
import { PriceTag } from './PriceTag';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';

const RollingStockPreviewModal = lazy(() =>
  import('../three3d/RollingStockPreviewModal').then((m) => ({
    default: m.RollingStockPreviewModal,
  }))
);

export type StockCategoryFilter =
  | 'all'
  | 'loco'
  | 'krl'
  | 'economy'
  | 'executive'
  | 'luxury'
  | 'support'
  | 'freight';

const CATEGORY_TABS: Array<{ id: StockCategoryFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'loco', label: 'Lokomotif' },
  { id: 'krl', label: 'KRL EMU' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'executive', label: 'Eksekutif' },
  { id: 'luxury', label: 'Luxury' },
  { id: 'support', label: 'Makan & Pembangkit' },
  { id: 'freight', label: 'Gerbong Barang' },
];

export function StandaloneStockCatalog({
  game,
  livery = 'plain',
}: {
  game: GameState;
  livery?: LiveryStyle;
}) {
  const buyRollingStockToInventory = useGameStore((s) => s.buyRollingStockToInventory);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const [category, setCategory] = useState<StockCategoryFilter>('all');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const locos = Object.values(LOCO_CATALOG);
  const carriages = Object.values(CARRIAGE_CATALOG);

  const visibleLocos = locos.filter((l) => {
    const isKrl = l.tractionType === 'electric_emu';
    if (category === 'all') return true;
    if (category === 'krl') return isKrl;
    if (category === 'loco') return !isKrl;
    return false;
  });
  const visibleCarriages = carriages.filter((c) => {
    const isKrl = c.tractionType === 'electric_emu' || c.role === 'commuter';
    if (category === 'all') return true;
    if (category === 'krl') return isKrl;
    if (category === 'loco') return false;
    if (category === 'freight') return isFreightCarriageSpec(c);
    if (category === 'economy') return c.role === 'economy';
    if (category === 'executive') return c.role === 'executive';
    if (category === 'luxury') return c.role === 'luxury';
    return c.role === 'dining' || c.role === 'power' || c.role === 'dining_power';
  });

  return (
    <div className="game-card u-gap-8">
      <div className="u-row u-between u-gap-6">
        <span className="u-fs-12-5 u-fw-600 u-c-ink">
          Katalog Sarana
        </span>
        <span className="mono u-fs-10-5 u-c-muted">
          {visibleLocos.length + visibleCarriages.length} model
        </span>
      </div>

      {/* Category Filter Pills */}
      <div className="u-flex u-gap-5 u-wrap">
        {CATEGORY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`game-btn ${category === t.id ? 'primary' : ''} u-p-5-11 u-fs-10-5`}
            onClick={() => {
              sfx.click();
              setCategory(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Visual Unit Grid with RealTrainUnitSvg side profiles */}
      <div className="u-grid u-gap-9" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))' }}>
        {visibleLocos.map((l) => {
          const unlocked = isLocoUnlockedByResearch(game, l.id);
          return (
            <div
              className="u-col u-gap-7 u-r-16 u-bg-surface"
              key={l.id}
              style={{ padding: '10px 11px', border: '1px solid var(--rule-soft)', boxShadow: '0 4px 14px rgba(0, 52, 92, 0.035)', opacity: unlocked ? 1 : 0.72 }}
            >
              <div className="catalog-coach-thumb">
                <RealTrainUnitSvg kind="loco" specId={l.id} livery={livery} view="side-card" hideBadge title={l.name} />
              </div>
              <div className="u-row u-gap-6">
                <div className="u-flex-1 u-min-w-0">
                  <div className="u-row u-between u-gap-4">
                    <div className="u-truncate u-fs-12 u-fw-600 u-c-ink">
                      {l.code}
                    </div>
                    {NON_KRL_VARIANT_BY_ID[l.id] && (
                      <button
                        type="button"
                        className="game-btn u-fs-9-5 u-shrink-0"
                        style={{ padding: '2px 8px' }}
                        title={`Inspeksi 3D ${l.code}`}
                        onClick={() => {
                          sfx.click();
                          setPreviewId(l.id);
                        }}
                      >
                        <Box size={10} /> 3D
                      </button>
                    )}
                  </div>
                  <div className="u-fs-10-5 u-c-muted u-fw-500">
                    {l.tractionType === 'electric_emu' ? (
                      <span className="u-iflex u-items-center u-gap-3 u-fw-600" style={{ color: '#0284c7' }}>
                        <Zap size={9} /> {l.maxSpeedKmh} km/j · {(l.seats ?? 54) + (l.standingCapacity ?? 106)} pax
                      </span>
                    ) : (
                      <>
                        {l.maxSpeedKmh} km/j · {l.maxCarriages} {l.freightSpecialized ? 'gerbong' : 'kereta'}
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="game-btn u-between u-fs-10-5"
                style={{ padding: '6px 11px' }}
                disabled={unlocked && game.cash < l.purchasePrice}
                onClick={() =>
                  unlocked
                    ? buyRollingStockToInventory('loco', l.id)
                    : setActivePanel('research')
                }
              >
                <span className="u-iflex u-items-center u-gap-4">
                  {unlocked ? <Plus size={10} /> : <Lock size={10} />}
                  {unlocked ? 'Beli Unit' : 'Riset R&D'}
                </span>
                {unlocked ? (
                  <PriceTag amount={l.purchasePrice} tone="price" size="xs" />
                ) : (
                  <strong className="mono u-c-violet">Terkunci</strong>
                )}
              </button>
            </div>
          );
        })}

        {visibleCarriages.map((c) => {
          const unlocked = isCarriageUnlockedByResearch(game, c.id);
          const isFreight = isFreightCarriageSpec(c);
          const specMeta = isFreight
            ? `${c.cargoCapacityTons ?? 0} ton`
            : c.role === 'commuter'
              ? `${c.seats + (c.standingCapacity ?? 0)} pax`
              : c.seats > 0
                ? `${c.seats} kursi`
                : c.role === 'dining_power'
                  ? `Restorasi · +${c.powerKw} kW`
                  : c.role === 'power'
                    ? `Pembangkit · +${c.powerKw} kW`
                    : 'Restorasi';
          return (
            <div
              className="u-col u-gap-7 u-r-16 u-bg-surface"
              key={c.id}
              style={{ padding: '10px 11px', border: '1px solid var(--rule-soft)', boxShadow: '0 4px 14px rgba(0, 52, 92, 0.035)', opacity: unlocked ? 1 : 0.72 }}
            >
              <div className="catalog-coach-thumb">
                <RealTrainUnitSvg kind={isFreight ? 'wagon' : 'coach'} specId={c.id} livery={livery} view="side-card" hideBadge title={c.name} />
              </div>
              <div className="u-row u-gap-6">
                <div className="u-flex-1 u-min-w-0">
                  <div className="u-row u-between u-gap-4">
                    <div className="u-truncate u-fs-12 u-fw-600 u-c-ink">
                      {c.code}
                    </div>
                    {NON_KRL_VARIANT_BY_ID[c.id] && (
                      <button
                        type="button"
                        className="game-btn u-fs-9-5 u-shrink-0"
                        style={{ padding: '2px 8px' }}
                        title={`Inspeksi 3D ${c.code}`}
                        onClick={() => {
                          sfx.click();
                          setPreviewId(c.id);
                        }}
                      >
                        <Box size={10} /> 3D
                      </button>
                    )}
                  </div>
                  <div className="u-fs-10-5 u-c-muted u-fw-500">
                    {specMeta}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="game-btn u-between u-fs-10-5"
                style={{ padding: '6px 11px' }}
                disabled={unlocked && game.cash < c.purchasePrice}
                onClick={() =>
                  unlocked
                    ? buyRollingStockToInventory('carriage', c.id)
                    : setActivePanel('research')
                }
              >
                <span className="u-iflex u-items-center u-gap-3">
                  {unlocked ? <Plus size={10} /> : <Lock size={10} />}
                  {unlocked ? 'Beli Unit' : 'Riset R&D'}
                </span>
                {unlocked ? (
                  <PriceTag amount={c.purchasePrice} tone="price" size="xs" />
                ) : (
                  <strong className="mono u-c-violet">Terkunci</strong>
                )}
              </button>
            </div>
          );
        })}
      </div>
      {previewId && (
        <Suspense fallback={null}>
          <RollingStockPreviewModal
            initialVariantId={previewId}
            game={game}
            onClose={() => setPreviewId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
