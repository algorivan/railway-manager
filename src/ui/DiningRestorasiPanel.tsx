import { useState } from 'react';
import {
  Check,
  Coffee,
  Cookie,
  Handshake,
  Sparkles,
  Store,
  TrainFront,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  DINING_CATEGORY_LABEL,
  DINING_VENDORS,
  DINING_VENDOR_BY_ID,
  STARTER_DINING_VENDOR_ID,
  computeTrainDiningSummary,
  ensureDiningState,
  getDailyDiningVendorFees,
  getPartneredMenuItems,
  getVendorMenuItems,
} from '../sim/diningCatalog';
import { computeConsistMetrics } from '../sim/economy';
import type { DiningCategory, GameState, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { assetUrl } from '../utils/assetUrl';
import { formatRupiahCompact } from './format';
import { PriceTag, formatMenuRupiah } from './PriceTag';

function CategoryIcon({ category }: { category: DiningCategory }) {
  if (category === 'heavy') return <UtensilsCrossed size={11} aria-hidden="true" />;
  if (category === 'drink') return <Coffee size={11} aria-hidden="true" />;
  return <Cookie size={11} aria-hidden="true" />;
}

export function TrainDiningMenuEditor({
  game,
  train,
  showVendorShortcut = true,
  compact = false,
}: {
  game: GameState;
  train: Trainset;
  showVendorShortcut?: boolean;
  compact?: boolean;
}) {
  const toggleTrainsetDiningItem = useGameStore((s) => s.toggleTrainsetDiningItem);
  const applyDiningPresetToTrainset = useGameStore((s) => s.applyDiningPresetToTrainset);
  const openDiningHub = useGameStore((s) => s.openDiningHub);

  const [catFilter, setCatFilter] = useState<'all' | DiningCategory>('all');
  const summary = computeTrainDiningSummary(game, train);

  if (!summary.hasDining) {
    return (
      <div className="dining-empty-box">
        <div className="dining-empty-head">
          <UtensilsCrossed size={14} aria-hidden="true" />
          <strong>Restorasi Belum Tersedia</strong>
        </div>
        <span>Pasang gerbong Kereta Makan (M1) atau Hybrid (MP1) untuk menjual menu vendor lokal.</span>
      </div>
    );
  }

  const partneredItems = getPartneredMenuItems(game);
  const filteredItems =
    catFilter === 'all'
      ? partneredItems
      : partneredItems.filter((item) => item.category === catFilter);
  const selectedSet = new Set(summary.selectedIds);
  const slotsFull = summary.selectedIds.length >= summary.capacity;

  return (
    <div className={`dining-train-editor${compact ? ' is-compact' : ''}`}>
      <div className="dining-editor-top">
        <div className="dining-editor-title-wrap">
          <span className="dining-editor-title">
            <UtensilsCrossed size={13} aria-hidden="true" /> Menu Restorasi
          </span>
          <span className="dining-slot-pill mono">
            {summary.selectedIds.length} dari {summary.capacity} slot
          </span>
          {summary.hasCompleteTrio && (
            <span className="dining-synergy-pill">
              <Sparkles size={10} aria-hidden="true" /> Paket Komplit +12%
            </span>
          )}
        </div>
        <div className="dining-editor-actions">
          <div className="dining-preset-group" role="group" aria-label="Preset menu restorasi">
            {(
              [
                ['komplit', 'Komplit'],
                ['eksekutif', 'Eksekutif'],
                ['hemat', 'Hemat'],
              ] as const
            ).map(([presetId, label]) => (
              <button
                key={presetId}
                type="button"
                className="dining-preset-btn"
                onClick={() => applyDiningPresetToTrainset(train.id, presetId)}
              >
                {label}
              </button>
            ))}
          </div>
          {showVendorShortcut && (
            <button
              type="button"
              className="dining-vendor-link-btn"
              onClick={() => {
                sfx.click();
                openDiningHub();
              }}
            >
              <Handshake size={11} aria-hidden="true" /> Mitra Vendor
            </button>
          )}
        </div>
      </div>

      <div className="dining-train-stats">
        <div className="dining-stat-tile">
          <span>Omzet Hari Ini</span>
          <strong className="mono">{formatRupiahCompact(train.todayDiningRevenue ?? 0)}</strong>
        </div>
        <div className="dining-stat-tile">
          <span>Laba Bersih</span>
          <strong className="mono is-good">{formatRupiahCompact(train.todayDiningProfit ?? 0)}</strong>
        </div>
        <div className="dining-stat-tile">
          <span>Terjual</span>
          <strong className="mono">{(train.todayDiningUnitsSold ?? 0).toLocaleString('id-ID')} porsi</strong>
        </div>
        <div className="dining-stat-tile">
          <span>Bonus Nyaman</span>
          <strong className="mono is-cobalt">+{summary.comfortBonus} poin</strong>
        </div>
      </div>

      <div className="dining-cat-filter" role="tablist" aria-label="Filter kategori menu">
        {(
          [
            ['all', `Semua (${partneredItems.length})`],
            ['heavy', DINING_CATEGORY_LABEL.heavy],
            ['drink', DINING_CATEGORY_LABEL.drink],
            ['snack', DINING_CATEGORY_LABEL.snack],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={catFilter === id}
            className={`dining-cat-pill${catFilter === id ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setCatFilter(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="dining-menu-grid">
        {filteredItems.map((item) => {
          const vendor = DINING_VENDOR_BY_ID[item.vendorId];
          const isSelected = selectedSet.has(item.id);
          const isDisabled = !isSelected && slotsFull;
          const profitPerUnit = item.sellPrice - item.unitCost;
          const marginPct = Math.round((profitPerUnit / item.sellPrice) * 100);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              disabled={isDisabled}
              className={`dining-menu-card${isSelected ? ' selected' : ''}`}
              onClick={() => toggleTrainsetDiningItem(train.id, item.id)}
            >
              <div className="dining-menu-card-head">
                <div className="dining-menu-photo-frame">
                  <img
                    className="dining-menu-photo"
                    src={assetUrl(item.imagePath)}
                    alt={item.name}
                    loading="lazy"
                  />
                  {vendor && (
                    <img
                      className="dining-menu-vendor-logo"
                      src={assetUrl(vendor.logoPath)}
                      alt={vendor.name}
                      loading="lazy"
                    />
                  )}
                </div>
                <div className="dining-menu-card-meta">
                  <strong>{item.name}</strong>
                  <span className="dining-menu-vendor-sub">
                    {vendor?.name ?? item.vendorId} · {item.tag}
                  </span>
                  <span className="dining-cat-chip">
                    <CategoryIcon category={item.category} />
                    {DINING_CATEGORY_LABEL[item.category]}
                  </span>
                </div>
                <span className={`dining-check-sq${isSelected ? ' checked' : ''}`} aria-hidden="true">
                  {isSelected && <Check size={11} />}
                </span>
              </div>
              <div className="dining-menu-card-foot">
                <PriceTag amount={item.sellPrice} compactMenu tone="price" size="xs" />
                <PriceTag
                  label={`+${formatMenuRupiah(profitPerUnit)}`}
                  suffix={`${marginPct}%`}
                  tone="profit"
                  size="xs"
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DiningVendorHub() {
  const game = useGameStore((s) => s.game);
  const signDiningVendor = useGameStore((s) => s.signDiningVendor);
  const cancelDiningVendor = useGameStore((s) => s.cancelDiningVendor);
  const openFleetAssembly = useGameStore((s) => s.openFleetAssembly);

  const [selectedTrainId, setSelectedTrainId] = useState<string>('');

  if (!game) return null;

  const dining = ensureDiningState(game);
  const partneredSet = new Set(dining.partneredVendorIds);
  const dailyFees = getDailyDiningVendorFees(game);

  const diningTrains = Object.values(game.trainsets).filter(
    (t) => computeConsistMetrics(t.locoSpecId, t.carriageSpecIds).hasDining
  );
  const activeTrain =
    diningTrains.find((t) => t.id === selectedTrainId) ?? diningTrains[0] ?? null;

  return (
    <div className="dining-hub">
      {/* Top 4-KPI Restorasi Strip */}
      <div className="dining-kpi-grid">
        <div className="dining-kpi-card">
          <span>OMZET F&amp;B HARI INI</span>
          <strong className="mono">{formatRupiahCompact(dining.todayGrossRevenue)}</strong>
        </div>
        <div className="dining-kpi-card">
          <span>LABA BERSIH F&amp;B</span>
          <strong className="mono is-good">{formatRupiahCompact(dining.todayNetProfit)}</strong>
        </div>
        <div className="dining-kpi-card">
          <span>PORSI TERJUAL</span>
          <strong className="mono">{dining.todayUnitsSold.toLocaleString('id-ID')} porsi</strong>
        </div>
        <div className="dining-kpi-card">
          <span>LISENSI MITRA HARIAN</span>
          <strong className="mono is-warn">{formatRupiahCompact(dailyFees)}</strong>
        </div>
      </div>

      {/* Section 1: Kemitraan Vendor F&B Lokal Nusantara */}
      <section className="dining-section" aria-label="Kemitraan Vendor Makanan Lokal">
        <div className="dining-section-head">
          <div className="dining-section-title">
            <Store size={14} aria-hidden="true" />
            <h3>Kemitraan Vendor Makanan &amp; Minuman Lokal</h3>
          </div>
          <span className="dining-slot-pill mono">
            {dining.partneredVendorIds.length} dari {DINING_VENDORS.length} mitra aktif
          </span>
        </div>

        <div className="dining-vendor-grid">
          {DINING_VENDORS.map((vendor) => {
            const isPartnered = partneredSet.has(vendor.id);
            const isStarter = vendor.id === STARTER_DINING_VENDOR_ID;
            const items = getVendorMenuItems(vendor.id);
            const canAfford = game.cash >= vendor.partnershipFee;
            const todayStat = dining.todaySalesByVendor[vendor.id];
            return (
              <div
                key={vendor.id}
                className={`dining-vendor-card${isPartnered ? ' is-partnered' : ''}`}
              >
                <div className="dining-vendor-card-head">
                  <div className="dining-vendor-logo-frame">
                    <img
                      className="dining-vendor-logo"
                      src={assetUrl(vendor.logoPath)}
                      alt={`Logo ${vendor.name}`}
                      loading="lazy"
                    />
                  </div>
                  <div className="dining-vendor-identity">
                    <strong>{vendor.name}</strong>
                    <span className="dining-vendor-tagline">
                      {vendor.tagline} · {vendor.originCity}
                    </span>
                  </div>
                  <span className={`dining-status-pill${isPartnered ? ' active' : ''}`}>
                    {isStarter ? 'Internal' : isPartnered ? 'Mitra Aktif' : 'Tersedia'}
                  </span>
                </div>

                <div className="dining-vendor-menu-preview">
                  {items.map((item) => (
                    <span key={item.id} className="dining-preview-chip">
                      <img
                        className="dining-preview-thumb"
                        src={assetUrl(item.imagePath)}
                        alt={item.name}
                        loading="lazy"
                      />
                      <span className="dining-preview-name">{item.name}</span>
                      <PriceTag amount={item.sellPrice} compactMenu tone="price" size="xs" />
                    </span>
                  ))}
                </div>

                <div className="dining-vendor-card-foot">
                  <div className="dining-vendor-cost-chips">
                    <PriceTag
                      amount={vendor.partnershipFee}
                      prefix="Kontrak"
                      tone={vendor.partnershipFee === 0 ? 'free' : 'cost'}
                      size="xs"
                    />
                    <PriceTag
                      amount={vendor.dailyLicenseFee}
                      prefix="Lisensi"
                      suffix={vendor.dailyLicenseFee > 0 ? 'hr' : undefined}
                      tone={vendor.dailyLicenseFee === 0 ? 'free' : 'fee'}
                      size="xs"
                    />
                    {isPartnered && todayStat && todayStat.units > 0 && (
                      <PriceTag
                        label={`+${formatRupiahCompact(todayStat.profit)}`}
                        suffix={`${todayStat.units} porsi`}
                        tone="profit"
                        size="xs"
                      />
                    )}
                  </div>

                  {isStarter ? (
                    <span className="dining-starter-note">Aktif Permanen</span>
                  ) : isPartnered ? (
                    <button
                      type="button"
                      className="game-btn danger dining-vendor-cta"
                      onClick={() => cancelDiningVendor(vendor.id)}
                    >
                      <X size={11} aria-hidden="true" /> Akhiri
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="game-btn primary dining-vendor-cta"
                      disabled={!canAfford}
                      onClick={() => signDiningVendor(vendor.id)}
                    >
                      <Handshake size={12} aria-hidden="true" /> Jalin Kerja Sama
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Pengaturan Menu per Trainset Restorasi */}
      <section className="dining-section" aria-label="Menu Restorasi per Trainset">
        <div className="dining-section-head">
          <div className="dining-section-title">
            <TrainFront size={14} aria-hidden="true" />
            <h3>Atur Menu per Trainset Restorasi</h3>
          </div>
          <span className="dining-slot-pill mono">{diningTrains.length} KA bermakan</span>
        </div>

        {diningTrains.length === 0 ? (
          <div className="dining-empty-box">
            <div className="dining-empty-head">
              <UtensilsCrossed size={14} aria-hidden="true" />
              <strong>Belum Ada Armada dengan Gerbong Restorasi</strong>
            </div>
            <span>Rakit atau tambahkan gerbong M1 (Kereta Makan) maupun MP1 (Hybrid) di menu Armada.</span>
            <button
              type="button"
              className="game-btn primary"
              style={{ alignSelf: 'flex-start', marginTop: 4 }}
              onClick={() => {
                sfx.click();
                openFleetAssembly();
              }}
            >
              <TrainFront size={12} aria-hidden="true" /> Buka Rakit Armada
            </button>
          </div>
        ) : (
          <>
            <div className="dining-train-selector" role="tablist" aria-label="Pilih trainset restorasi">
              {diningTrains.map((tr) => {
                const isSelected = activeTrain?.id === tr.id;
                const trSummary = computeTrainDiningSummary(game, tr);
                return (
                  <button
                    key={tr.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`dining-train-tab${isSelected ? ' active' : ''}`}
                    onClick={() => {
                      sfx.click();
                      setSelectedTrainId(tr.id);
                    }}
                  >
                    <strong>{tr.name}</strong>
                    <span className="mono">
                      {trSummary.selectedIds.length} dari {trSummary.capacity} menu
                    </span>
                  </button>
                );
              })}
            </div>
            {activeTrain && (
              <TrainDiningMenuEditor
                game={game}
                train={activeTrain}
                showVendorShortcut={false}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
