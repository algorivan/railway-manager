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
  getDailyDiningVendorFees,
  getDiningPresets,
  getPartneredMenuItems,
  getRoutesForDiningPreset,
  getVendorMenuItems,
} from '../sim/diningCatalog';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import type { DiningCategory, DiningPerishability, GameState, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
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
        <span>Pasang gerbong Kereta Makan (M1) atau Hybrid (MP1) untuk melayani menu Restorasi.</span>
      </div>
    );
  }

  const route = train.routeId ? game.routes[train.routeId] : null;
  const fit = evaluateDiningPresetFit(game, summary.selectedIds, route, train.carriageSpecIds);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        padding: '8px 10px',
        background: 'var(--surface-alt)',
        border: '1px solid var(--rule-soft)',
        borderRadius: 8,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
          <UtensilsCrossed size={12} color="var(--cobalt)" aria-hidden="true" />
          <strong>{summary.activePresetName}</strong>
          <span
            className="badge-tag mono"
            style={{
              background: gradeColor(fit.grade),
              color: '#fff',
              fontSize: 9,
              padding: '1px 5px',
            }}
          >
            Grade {fit.grade}
          </span>
          <span className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
            {summary.selectedIds.length} dari {summary.capacity} menu ·{' '}
            {summary.facilityType === 'full_m1' ? 'Dapur M1' : 'Kafe MP1'}
          </span>
        </div>
        <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span>
            Laba hari ini{' '}
            <strong style={{ color: (train.todayDiningProfit ?? 0) < 0 ? 'var(--vermilion)' : 'var(--emerald)' }}>
              {(train.todayDiningProfit ?? 0) >= 0 ? '+' : ''}
              {formatRupiahCompact(train.todayDiningProfit ?? 0)}
            </strong>
          </span>
          <span>·</span>
          <span>{(train.todayDiningUnitsSold ?? 0).toLocaleString('id-ID')} porsi</span>
          {fit.warnings[0] && (
            <>
              <span>·</span>
              <span style={{ color: 'var(--amber)', fontWeight: 700 }}>{fit.warnings[0]}</span>
            </>
          )}
        </div>
      </div>
      <button
        type="button"
        className="game-btn primary"
        style={{ padding: '5px 9px', fontSize: 10 }}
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
  const game = useGameStore((s) => s.game);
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
  const dailyFees = getDailyDiningVendorFees(game);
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
      {/* Top 4-KPI Restorasi Strip */}
      <div className="dining-kpi-grid">
        <div className="dining-kpi-card">
          <span>OMZET F&amp;B HARI INI</span>
          <strong className="mono">{formatRupiahCompact(dining.todayGrossRevenue)}</strong>
        </div>
        <div className="dining-kpi-card">
          <span>LABA BERSIH F&amp;B</span>
          <strong
            className={`mono${dining.todayNetProfit < 0 ? ' is-warn' : ' is-good'}`}
          >
            {dining.todayNetProfit >= 0 ? '+' : ''}
            {formatRupiahCompact(dining.todayNetProfit)}
          </strong>
        </div>
        <div className="dining-kpi-card">
          <span>PORSI TERJUAL</span>
          <strong className="mono">{dining.todayUnitsSold.toLocaleString('id-ID')} porsi</strong>
        </div>
        <div className="dining-kpi-card">
          <span>BASI &amp; LISENSI</span>
          <strong className="mono is-warn">
            {formatRupiahCompact((dining.todaySpoilageCost ?? 0) + dailyFees)}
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
            className="game-btn primary"
            style={{ padding: '4px 9px', fontSize: 10 }}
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
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              flexWrap: 'wrap',
              padding: '8px 10px',
              background: 'var(--surface-alt)',
              border: '1px solid var(--cobalt)',
              borderRadius: 8,
            }}
            onSubmit={(e) => {
              e.preventDefault();
              handleCreatePreset();
            }}
          >
            <input
              className="game-input"
              style={{ flex: 1, minWidth: 160, padding: '5px 8px', fontSize: 11 }}
              placeholder="Nama paket (mis. Kopi Pagi Komuter / Argo Malam)..."
              maxLength={36}
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
            />
            <button type="submit" className="game-btn primary" style={{ padding: '5px 10px', fontSize: 10.5 }}>
              <Check size={12} /> Simpan Paket
            </button>
            <button
              type="button"
              className="game-btn"
              style={{ padding: '5px 8px', fontSize: 10.5 }}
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
                    style={{ display: 'flex', gap: 4, alignItems: 'center' }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateDiningPreset(activePreset.id, { name: editNameDraft });
                      setEditingPresetName(false);
                    }}
                  >
                    <input
                      className="game-input"
                      style={{ padding: '3px 7px', fontSize: 11, width: 170 }}
                      value={editNameDraft}
                      maxLength={36}
                      onChange={(e) => setEditNameDraft(e.target.value)}
                    />
                    <button type="submit" className="game-btn primary" style={{ padding: '3px 6px' }}>
                      <Check size={11} />
                    </button>
                    <button
                      type="button"
                      className="game-btn"
                      style={{ padding: '3px 6px' }}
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
                        className="badge-tag mono"
                        style={{
                          background: perishabilityColor(
                            presetFitPreview.riskLevel === 'tinggi'
                              ? 'high'
                              : presetFitPreview.riskLevel === 'sedang'
                                ? 'medium'
                                : 'low'
                          ),
                          color: '#fff',
                          fontSize: 9,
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
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '3px 7px', fontSize: 9.5 }}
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
                      className="game-btn"
                      style={{ padding: '3px 7px', fontSize: 9.5, color: 'var(--vermilion)' }}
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
              style={{
                padding: '8px 10px',
                background: 'var(--paper)',
                border: '1px solid var(--rule-soft)',
                borderRadius: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                  fontSize: 10.5,
                }}
              >
                <span style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <RouteIcon size={12} color="var(--cobalt)" aria-hidden="true" />
                  Alokasi ke Relasi
                </span>
                <span className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                  {isDefaultPreset
                    ? 'Otomatis berlaku untuk semua relasi tanpa paket khusus'
                    : 'M1 pakai maks 6 menu · MP1 pakai 4 menu teratas'}
                </span>
              </div>

              {/* Existing Allocated Routes Displayed as Tags */}
              <div
                role="list"
                aria-label="Relasi yang menggunakan paket ini"
                style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}
              >
                {allocatedRoutes.length === 0 ? (
                  <span style={{ fontSize: 10, color: 'var(--muted)' }}>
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
                        key={route.id}
                        role="listitem"
                        title={
                          fit.warnings.length > 0
                            ? `Grade ${fit.grade} (${fit.warnings.join('; ')})`
                            : `Grade ${fit.grade} · ${fit.tags.join(' · ') || 'Sesuai'}`
                        }
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '3px 7px',
                          borderRadius: 999,
                          background: 'var(--surface)',
                          border: `1px solid ${fit.warnings.length > 0 ? 'var(--amber)' : 'var(--rule)'}`,
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 16,
                            height: 16,
                            borderRadius: 999,
                            background: gradeColor(fit.grade),
                            color: '#fff',
                            fontSize: 9,
                            fontWeight: 800,
                          }}
                        >
                          {fit.grade}
                        </span>
                        <span>{route.name}</span>
                        <small className="mono" style={{ color: 'var(--muted)', fontSize: 9 }}>
                          {origCode}↔{destCode}
                        </small>
                        {fit.warnings.length > 0 && (
                          <AlertTriangle size={10} color="var(--amber)" aria-hidden="true" />
                        )}
                        {!isDefaultPreset && (
                          <button
                            type="button"
                            aria-label={`Lepas ${route.name} dari paket`}
                            title="Kembalikan relasi ke Paket Default"
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--muted)',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 190, maxWidth: 340 }}>
                    <SearchableSelect
                      value={allocRouteDraft}
                      placeholder="Pilih relasi untuk dialokasikan..."
                      searchPlaceholder="Cari nama atau stasiun relasi..."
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
                    className="game-btn primary"
                    style={{ padding: '6px 10px', fontSize: 10.5 }}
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
                <div
                  style={{
                    fontSize: 9.5,
                    color: 'var(--amber)',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    flexWrap: 'wrap',
                  }}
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
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className="dining-cat-chip">
                            <CategoryIcon category={item.category} />
                            {DINING_CATEGORY_LABEL[item.category]}
                          </span>
                          <span
                            className="mono"
                            style={{
                              fontSize: 8.5,
                              fontWeight: 800,
                              color: perishabilityColor(item.perishability),
                            }}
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
