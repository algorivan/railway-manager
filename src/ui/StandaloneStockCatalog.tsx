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
    <div className="game-card" style={{ gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink)' }}>
          BELI SATUAN KE GUDANG
        </span>
        <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
          {visibleLocos.length + visibleCarriages.length} model
        </span>
      </div>

      {/* Category Filter Pills */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {CATEGORY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`game-btn ${category === t.id ? 'primary' : ''}`}
            style={{ padding: '3px 8px', fontSize: 9.5 }}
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: 7 }}>
        {visibleLocos.map((l) => {
          const unlocked = isLocoUnlockedByResearch(game, l.id);
          return (
            <div
              key={l.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '7px 8px',
                borderRadius: 8,
                background: 'var(--paper)',
                border: '1px solid var(--rule-soft)',
                opacity: unlocked ? 1 : 0.72,
              }}
            >
              <div className="catalog-coach-thumb">
                <RealTrainUnitSvg kind="loco" specId={l.id} livery={livery} view="side-card" hideBadge title={l.name} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {l.code}
                    </div>
                    {NON_KRL_VARIANT_BY_ID[l.id] && (
                      <button
                        type="button"
                        className="game-btn"
                        style={{ fontSize: 9, padding: '1px 5px', flexShrink: 0 }}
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
                  <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                    {l.tractionType === 'electric_emu' ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#0284c7', fontWeight: 700 }}>
                        <Zap size={9} /> {l.maxSpeedKmh} km/j · {(l.seats ?? 54) + (l.standingCapacity ?? 106)} pax · LAA
                      </span>
                    ) : (
                      <>
                        {l.maxSpeedKmh} km/j · {l.maxWeightTons}t · maks {l.maxCarriages} {l.freightSpecialized ? 'gb' : 'kr'}
                        {l.floodCapable ? ' · banjir' : ''}
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={`game-btn ${unlocked ? '' : ''}`}
                style={{ justifyContent: 'space-between', padding: '4px 8px', fontSize: 10 }}
                disabled={unlocked && game.cash < l.purchasePrice}
                onClick={() =>
                  unlocked
                    ? buyRollingStockToInventory('loco', l.id)
                    : setActivePanel('research')
                }
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  {unlocked ? <Plus size={10} /> : <Lock size={10} />}
                  {unlocked ? 'Beli Unit' : 'Riset R&D'}
                </span>
                {unlocked ? (
                  <PriceTag amount={l.purchasePrice} tone="price" size="xs" />
                ) : (
                  <strong className="mono" style={{ color: '#7c3aed' }}>Terkunci</strong>
                )}
              </button>
            </div>
          );
        })}

        {visibleCarriages.map((c) => {
          const unlocked = isCarriageUnlockedByResearch(game, c.id);
          const isFreight = isFreightCarriageSpec(c);
          const specMeta = isFreight
            ? `${c.cargoCapacityTons ?? 0}t${c.cargoVolumeTeu ? ` · ${c.cargoVolumeTeu} TEU` : ''} · maks ${c.maxSpeedKmh ?? 80} km/j`
            : c.role === 'commuter'
              ? `${c.seats + (c.standingCapacity ?? 0)} pax · LAA · ${c.weightTons}t`
              : c.seats > 0
                ? `${c.seats} kursi · ${c.weightTons}t`
                : c.role === 'dining_power'
                  ? `+${c.powerKw} kW · Resto`
                  : c.role === 'power'
                    ? `+${c.powerKw} kW AC`
                    : `Restorasi · ${c.weightTons}t`;
          return (
            <div
              key={c.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '7px 8px',
                borderRadius: 8,
                background: 'var(--paper)',
                border: '1px solid var(--rule-soft)',
                opacity: unlocked ? 1 : 0.72,
              }}
            >
              <div className="catalog-coach-thumb">
                <RealTrainUnitSvg kind={isFreight ? 'wagon' : 'coach'} specId={c.id} livery={livery} view="side-card" hideBadge title={c.name} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {c.code}
                    </div>
                    {NON_KRL_VARIANT_BY_ID[c.id] && (
                      <button
                        type="button"
                        className="game-btn"
                        style={{ fontSize: 9, padding: '1px 5px', flexShrink: 0 }}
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
                  <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                    {specMeta}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="game-btn"
                style={{ justifyContent: 'space-between', padding: '4px 8px', fontSize: 10 }}
                disabled={unlocked && game.cash < c.purchasePrice}
                onClick={() =>
                  unlocked
                    ? buyRollingStockToInventory('carriage', c.id)
                    : setActivePanel('research')
                }
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  {unlocked ? <Plus size={10} /> : <Lock size={10} />}
                  {unlocked ? 'Beli Unit' : 'Riset R&D'}
                </span>
                {unlocked ? (
                  <PriceTag amount={c.purchasePrice} tone="price" size="xs" />
                ) : (
                  <strong className="mono" style={{ color: '#7c3aed' }}>Terkunci</strong>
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
