import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Coffee,
  Cookie,
  Handshake,
  Package,
  Pencil,
  Plus,
  Route as RouteIcon,
  Sparkles,
  Store,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  DEFAULT_DINING_PRESET_ID,
  DINING_CATEGORY_LABEL,
  DINING_VENDORS,
  DINING_VENDOR_BY_ID,
  PERISHABILITY_LABEL,
  STARTER_DINING_VENDOR_ID,
  computeTrainDiningSummary,
  ensureDiningState,
  evaluateDiningPresetFit,
  getDiningPresets,
  getPartneredMenuItems,
  getRoutesForDiningPreset,
  getVendorMenuItems,
} from '../sim/diningCatalog';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import type { DiningCategory, DiningPerishability, GameState, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import { assetUrl } from '../utils/assetUrl';
import { formatRupiahCompact } from './format';
import { PriceTag, formatMenuRupiah } from './PriceTag';
import { SearchableSelect } from './SearchableSelect';

function CategoryIcon({ category }: { category: DiningCategory }) {
  if (category === 'heavy') return <UtensilsCrossed size={11} aria-hidden="true" />;
  if (category === 'drink') return <Coffee size={11} aria-hidden="true" />;
  return <Cookie size={11} aria-hidden="true" />;
}

function gradeColor(grade: 'A' | 'B' | 'C' | 'D'): string {
  if (grade === 'A') return 'var(--emerald)';
  if (grade === 'B') return 'var(--cobalt)';
  if (grade === 'C') return 'var(--amber)';
  return 'var(--vermilion)';
}

function perishabilityColor(p: DiningPerishability): string {
  if (p === 'high') return 'var(--vermilion)';
  if (p === 'medium') return 'var(--amber)';
  return 'var(--emerald)';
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
        <span>Pasang gerbong M1 atau MP1.</span>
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
          <strong className="mono"><PriceTag amount={train.todayDiningRevenue ?? 0} total plain /></strong>
        </div>
        <div className="dining-stat-tile">
          <span>Laba Bersih</span>
          <strong className="mono is-good"><PriceTag amount={train.todayDiningProfit ?? 0} total plain /></strong>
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

export function TrainDiningSummaryStrip({
  game,
  train,
}: {
  game: GameState;
  train: Trainset;
}) {
  const openDiningHub = useGameStore((s) => s.openDiningHub);
  const summary = computeTrainDiningSummary(game, train);

  if (!summary.hasDining) {
    return (
      <div className="dining-empty-box">
        <div className="dining-empty-head">
          <UtensilsCrossed size={14} aria-hidden="true" />
          <strong>Restorasi Belum Tersedia</strong>
        </div>
        <span>Pasang gerbong M1 atau MP1.</span>
      </div>
    );
  }

  return (
    <div
      className="u-row u-between u-gap-10 u-wrap u-p-10-12 u-bg-surface-alt u-r-16"
      style={{ border: '1px solid transparent' }}
    >
      <div className="u-row u-gap-7 u-wrap u-fs-11-5">
        <UtensilsCrossed size={13} color="var(--cobalt)" aria-hidden="true" />
        <strong>{summary.activePresetName}</strong>
        <span className="mono u-fs-10-5 u-c-muted u-fw-500">
          {summary.selectedIds.length}/{summary.capacity} menu
        </span>
      </div>
      <button
        type="button"
        className="game-btn primary u-fs-10-5"
        style={{ padding: '6px 12px' }}
        onClick={() => {
          sfx.click();
          openDiningHub();
        }}
      >
        <UtensilsCrossed size={11} aria-hidden="true" /> Atur di Restorasi
      </button>
    </div>
  );
}

export function DiningVendorHub() {
  const game = usePacedGame();
  const signDiningVendor = useGameStore((s) => s.signDiningVendor);
  const cancelDiningVendor = useGameStore((s) => s.cancelDiningVendor);
  const createDiningPreset = useGameStore((s) => s.createDiningPreset);
  const updateDiningPreset = useGameStore((s) => s.updateDiningPreset);
  const deleteDiningPreset = useGameStore((s) => s.deleteDiningPreset);
  const assignDiningPresetToRoute = useGameStore((s) => s.assignDiningPresetToRoute);
  const unassignDiningPresetFromRoute = useGameStore((s) => s.unassignDiningPresetFromRoute);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(DEFAULT_DINING_PRESET_ID);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [editingPresetName, setEditingPresetName] = useState(false);
  const [editNameDraft, setEditNameDraft] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | DiningCategory>('all');
  const [allocRouteDraft, setAllocRouteDraft] = useState<string>('');

  if (!game) return null;

  const dining = ensureDiningState(game);
  const partneredSet = new Set(dining.partneredVendorIds);
  const presets = getDiningPresets(game);
  const activePreset =
    presets.find((p) => p.id === selectedPresetId) ?? presets[0];
  const isDefaultPreset = Boolean(
    activePreset && (activePreset.id === DEFAULT_DINING_PRESET_ID || activePreset.isDefault)
  );

  const allRoutes = sortRoutesNewestFirst(game.routes);
  const allocatedRoutes = activePreset
    ? getRoutesForDiningPreset(game, activePreset.id)
    : [];
  const allocatedRouteIdSet = new Set(allocatedRoutes.map((r) => r.id));
  const allocatableRoutes = allRoutes.filter((r) => !allocatedRouteIdSet.has(r.id));

  const partneredItems = getPartneredMenuItems(game);
  const filteredItems =
    catFilter === 'all'
      ? partneredItems
      : partneredItems.filter((item) => item.category === catFilter);
  const selectedItemSet = new Set(activePreset?.itemIds ?? []);
  const slotsFull = selectedItemSet.size >= 6;
  const presetCats = new Set(
    (activePreset?.itemIds ?? [])
      .map((id) => partneredItems.find((i) => i.id === id)?.category)
      .filter(Boolean)
  );
  const hasCompleteTrio =
    presetCats.has('heavy') && presetCats.has('drink') && presetCats.has('snack');

  const presetFitPreview = activePreset
    ? evaluateDiningPresetFit(game, activePreset.itemIds, allocatedRoutes[0] ?? allRoutes[0] ?? null)
    : null;

  const togglePresetItem = (itemId: string) => {
    if (!activePreset) return;
    if (selectedItemSet.has(itemId)) {
      updateDiningPreset(activePreset.id, {
        itemIds: activePreset.itemIds.filter((id) => id !== itemId),
      });
    } else if (activePreset.itemIds.length < 6) {
      updateDiningPreset(activePreset.id, {
        itemIds: [...activePreset.itemIds, itemId],
      });
    }
  };

  const handleCreatePreset = () => {
    const trimmed = newPresetName.trim() || `Paket Menu ${presets.length + 1}`;
    const createdId = createDiningPreset({
      name: trimmed,
      itemIds: activePreset ? [...activePreset.itemIds] : [],
    });
    setCreatingNew(false);
    setNewPresetName('');
    if (createdId) {
      setSelectedPresetId(createdId);
    }
  };

  const handleAllocateRoute = (routeId: string) => {
    if (!activePreset || !routeId) return;
    assignDiningPresetToRoute(activePreset.id, routeId);
    setAllocRouteDraft('');
  };

  return (
    <div className="dining-hub">
      {/* Top 2 Soft-Touch Restorasi Summary Cards */}
      <div className="dining-kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <div className="dining-kpi-card">
          <span>Penjualan Hari Ini</span>
          <strong className="mono"><PriceTag amount={dining.todayGrossRevenue} total plain /></strong>
        </div>
        <div className="dining-kpi-card">
          <span>Laba Bersih</span>
          <strong
            className={`mono${dining.todayNetProfit < 0 ? ' is-warn' : ' is-good'}`}
          >
            {dining.todayNetProfit >= 0 ? '+' : ''}
            <PriceTag amount={dining.todayNetProfit} total plain />
          </strong>
        </div>
      </div>

      {/* Section 1: Preset Paket Menu & Alokasi ke Relasi (Centralized Preset-First Flow) */}
      <section className="dining-section" aria-label="Paket Menu Restorasi & Alokasi Relasi">
        <div className="dining-section-head">
          <div className="dining-section-title">
            <Package size={14} aria-hidden="true" />
            <h3>Paket Menu &amp; Alokasi Relasi</h3>
          </div>
          <button
            type="button"
            className="game-btn primary u-p-4-9 u-fs-10"
            onClick={() => {
              sfx.click();
              setCreatingNew((v) => !v);
              setNewPresetName('');
            }}
          >
            <Plus size={11} aria-hidden="true" /> Buat Paket
          </button>
        </div>

        {/* Inline New Preset Creation Bar */}
        {creatingNew && (
          <form
            className="u-row u-gap-6 u-wrap u-p-8-10 u-bg-surface-alt u-r-8"
            style={{ border: '1px solid var(--cobalt)' }}
            onSubmit={(e) => {
              e.preventDefault();
              handleCreatePreset();
            }}
          >
            <input
              className="game-input u-flex-1 u-p-5-8 u-fs-11"
              style={{ minWidth: 160 }}
              placeholder="Nama paket"
              maxLength={36}
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
            />
            <button type="submit" className="game-btn primary u-p-5-10 u-fs-10-5">
              <Check size={12} /> Simpan Paket
            </button>
            <button
              type="button"
              className="game-btn u-p-5-8 u-fs-10-5"
              onClick={() => setCreatingNew(false)}
            >
              Batal
            </button>
          </form>
        )}

        {/* Step 1: Select Preset Pill Bar */}
        <div className="dining-train-selector" role="tablist" aria-label="Daftar paket menu restorasi">
          {presets.map((preset) => {
            const isSelected = activePreset?.id === preset.id;
            const routeCnt = getRoutesForDiningPreset(game, preset.id).length;
            return (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`dining-train-tab${isSelected ? ' active' : ''}`}
                onClick={() => {
                  sfx.click();
                  setSelectedPresetId(preset.id);
                  setEditingPresetName(false);
                  setAllocRouteDraft('');
                }}
              >
                <strong>{preset.name}</strong>
                <span className="mono">
                  {preset.itemIds.length} menu · {routeCnt} relasi
                </span>
              </button>
            );
          })}
        </div>

        {activePreset && (
          <div className="dining-train-editor">
            {/* Active Preset Header + Rename / Delete */}
            <div className="dining-editor-top">
              <div className="dining-editor-title-wrap">
                {editingPresetName ? (
                  <form
                    className="u-row u-gap-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateDiningPreset(activePreset.id, { name: editNameDraft });
                      setEditingPresetName(false);
                    }}
                  >
                    <input
                      className="game-input u-p-3-7 u-fs-11"
                      style={{ width: 170 }}
                      value={editNameDraft}
                      maxLength={36}
                      onChange={(e) => setEditNameDraft(e.target.value)}
                    />
                    <button type="submit" className="game-btn primary u-p-3-6">
                      <Check size={11} />
                    </button>
                    <button
                      type="button"
                      className="game-btn u-p-3-6"
                      onClick={() => setEditingPresetName(false)}
                    >
                      <X size={11} />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="dining-editor-title">
                      <Package size={13} aria-hidden="true" /> {activePreset.name}
                    </span>
                    <span className="dining-slot-pill mono">
                      {activePreset.itemIds.length} dari 6 slot
                    </span>
                    {hasCompleteTrio && (
                      <span className="dining-synergy-pill">
                        <Sparkles size={10} aria-hidden="true" /> Paket Komplit +12%
                      </span>
                    )}
                    {presetFitPreview && (
                      <span
                        className="badge-tag mono u-c-white u-fs-9"
                        style={{
                          background: perishabilityColor(
                              presetFitPreview.riskLevel === 'tinggi'
                                ? 'high'
                                : presetFitPreview.riskLevel === 'sedang'
                                  ? 'medium'
                                  : 'low'
                            ),
                          padding: '1.5px 6px',
                        }}
                      >
                        {presetFitPreview.riskLabel}
                      </span>
                    )}
                  </>
                )}
              </div>

              {!editingPresetName && (
                <div className="u-row u-gap-4">
                  <button
                    type="button"
                    className="game-btn u-p-3-7 u-fs-9-5"
                    onClick={() => {
                      sfx.click();
                      setEditingPresetName(true);
                      setEditNameDraft(activePreset.name);
                    }}
                  >
                    <Pencil size={10} /> Ubah Nama
                  </button>
                  {!isDefaultPreset && (
                    <button
                      type="button"
                      className="game-btn u-p-3-7 u-fs-9-5 u-c-vermilion"
                      onClick={() => {
                        deleteDiningPreset(activePreset.id);
                        setSelectedPresetId(DEFAULT_DINING_PRESET_ID);
                      }}
                    >
                      <Trash2 size={10} /> Hapus
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: Route Allocation Box (Existing Routes as Tags + Compact Dropdown) */}
            <div
              className="u-col u-p-8-10 u-bg-paper u-r-8 u-gap-7"
              style={{ border: '1px solid var(--rule-soft)' }}
            >
              <div className="u-row u-between u-gap-6 u-wrap u-fs-11"
              >
                <span className="u-iflex u-fw-600 u-items-center u-gap-5">
                  <RouteIcon size={12} color="var(--cobalt)" aria-hidden="true" />
                  Alokasi ke Relasi
                </span>
              </div>

              {/* Existing Allocated Routes Displayed as Tags */}
              <div
                className="u-row u-wrap u-gap-5"
                role="list"
                aria-label="Relasi yang menggunakan paket ini"
              >
                {allocatedRoutes.length === 0 ? (
                  <span className="u-fs-10 u-c-muted">
                    Belum ada relasi dialokasikan ke paket ini.
                  </span>
                ) : (
                  allocatedRoutes.map((route) => {
                    const fit = evaluateDiningPresetFit(game, activePreset.itemIds, route);
                    const origCode = game.stations[route.stationIds[0]]?.code ?? route.stationIds[0];
                    const destCode =
                      game.stations[route.stationIds[route.stationIds.length - 1]]?.code ??
                      route.stationIds[route.stationIds.length - 1];
                    return (
                      <span
                        className="u-iflex u-items-center u-gap-5 u-p-3-7 u-r-full u-bg-surface u-fs-10 u-fw-700"
                        key={route.id}
                        role="listitem"
                        title={
                          fit.warnings.length > 0
                            ? `Grade ${fit.grade} (${fit.warnings.join('; ')})`
                            : `Grade ${fit.grade} · ${fit.tags.join(' · ') || 'Sesuai'}`
                        }
                        style={{ border: `1px solid ${fit.warnings.length > 0 ? 'var(--amber)' : 'var(--rule)'}` }}
                      >
                        <span
                          className="mono u-iflex u-items-center u-justify-center u-r-full u-c-white u-fs-9 u-fw-800"
                          style={{ width: 16, height: 16, background: gradeColor(fit.grade) }}
                        >
                          {fit.grade}
                        </span>
                        <span>{route.name}</span>
                        <small className="mono u-c-muted u-fs-9">
                          {origCode}↔{destCode}
                        </small>
                        {fit.warnings.length > 0 && (
                          <AlertTriangle size={10} color="var(--amber)" aria-hidden="true" />
                        )}
                        {!isDefaultPreset && (
                          <button
                            className="u-iflex u-border-none u-bg-none u-c-muted u-pointer u-items-center"
                            type="button"
                            aria-label={`Lepas ${route.name} dari paket`}
                            title="Kembalikan relasi ke Paket Default"
                            style={{ padding: 0 }}
                            onClick={() => unassignDiningPresetFromRoute(route.id)}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </span>
                    );
                  })
                )}
              </div>

              {/* Compact Route Picker Dropdown to Allocate Preset */}
              {allRoutes.length > 0 && allocatableRoutes.length > 0 && (
                <div className="u-row u-gap-6 u-wrap">
                  <div className="u-flex-1" style={{ minWidth: 190, maxWidth: 340 }}>
                    <SearchableSelect
                      value={allocRouteDraft}
                      placeholder="Pilih relasi"
                      searchPlaceholder="Cari relasi..."
                      options={allocatableRoutes.map((route) => {
                        const fit = evaluateDiningPresetFit(game, activePreset.itemIds, route);
                        const origCode =
                          game.stations[route.stationIds[0]]?.code ?? route.stationIds[0];
                        const destCode =
                          game.stations[route.stationIds[route.stationIds.length - 1]]?.code ??
                          route.stationIds[route.stationIds.length - 1];
                        return {
                          value: route.id,
                          label: route.name,
                          sublabel: `${origCode}↔${destCode} · ${route.totalDistanceKm} km${
                            fit.warnings[0] ? ` · ${fit.warnings[0]}` : ''
                          }`,
                          badge: `Grade ${fit.grade}`,
                          badgeColor: gradeColor(fit.grade),
                        };
                      })}
                      onChange={(rid) => {
                        setAllocRouteDraft(rid);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="game-btn primary u-p-6-10 u-fs-10-5"
                    disabled={!allocRouteDraft}
                    onClick={() => handleAllocateRoute(allocRouteDraft)}
                  >
                    <Plus size={11} aria-hidden="true" /> Alokasikan
                  </button>
                </div>
              )}

              {/* Concise Warning Summary if any allocated route has a mismatch */}
              {allocatedRoutes.some(
                (r) => evaluateDiningPresetFit(game, activePreset.itemIds, r).warnings.length > 0
              ) && (
                <div className="u-row u-fs-9-5 u-c-amber u-fw-700 u-gap-5 u-wrap"
                >
                  <AlertTriangle size={11} aria-hidden="true" />
                  <span>
                    {allocatedRoutes
                      .map((r) => {
                        const w = evaluateDiningPresetFit(game, activePreset.itemIds, r).warnings[0];
                        return w ? `${r.name}: ${w}` : null;
                      })
                      .filter(Boolean)
                      .slice(0, 2)
                      .join(' · ')}
                  </span>
                </div>
              )}
            </div>

            {/* Step 3: Select Menu Items for This Preset */}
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
                const isSelected = selectedItemSet.has(item.id);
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
                    onClick={() => togglePresetItem(item.id)}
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
                        <div className="u-row u-gap-4 u-wrap">
                          <span className="dining-cat-chip">
                            <CategoryIcon category={item.category} />
                            {DINING_CATEGORY_LABEL[item.category]}
                          </span>
                          <span
                            className="mono u-fs-8-5 u-fw-800"
                            style={{ color: perishabilityColor(item.perishability) }}
                          >
                            {PERISHABILITY_LABEL[item.perishability]}
                          </span>
                        </div>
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
        )}
      </section>

      {/* Section 2: Kemitraan Vendor F&B Lokal Nusantara */}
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
                        label={`${todayStat.profit >= 0 ? '+' : ''}${formatRupiahCompact(todayStat.profit)}`}
                        suffix={`${todayStat.units} porsi`}
                        tone={todayStat.profit < 0 ? 'cost' : 'profit'}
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
    </div>
  );
}
