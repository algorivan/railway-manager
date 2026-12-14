import { useState } from 'react';
import { BookmarkPlus, Check, FlaskConical, Lock, Sliders, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  BOGIE_LIST,
  FACILITY_LIST,
  formatTrainmark,
  getDefaultCarriageConfig,
  getResearchRequirementForComponent,
  getSeatLayoutsForRole,
  isBogieUnlocked,
  isFacilityUnlocked,
  isSeatLayoutUnlocked,
  resolveCustomLivery,
  resolveDepotTrainmarkCode,
  resolveEffectiveCarriageStats,
} from '../sim/carriageCustomization';
import { CARRIAGE_CATALOG } from '../sim/javaData';
import type {
  BogieTypeId,
  CarriageCustomConfig,
  CarriageFacilityId,
  GameState,
  LiveryStyle,
  SeatLayoutId,
} from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import {
  BogieIllustrationSvg,
  FacilityIllustrationSvg,
  LiveryCoachPreviewSvg,
  SeatFloorplanSvg,
} from './CoachPartIllustrations';
import { PriceTag } from './PriceTag';

const DEPOT_CODE_PRESETS = ['JAKK', 'BD', 'CN', 'SMC', 'YK', 'SLO', 'SBI'];

export function CoachConfiguratorModal({
  game,
  specId,
  initialConfig,
  livery,
  customLiveryId,
  defaultDepotStationId,
  onConfirm,
  onClose,
}: {
  game: GameState;
  specId: string;
  initialConfig?: CarriageCustomConfig | null;
  livery: LiveryStyle;
  customLiveryId?: string | null;
  defaultDepotStationId?: string;
  onConfirm: (config: CarriageCustomConfig) => void;
  onClose: () => void;
}) {
  const saveCoachBlueprint = useGameStore((s) => s.saveCoachBlueprint);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const baseSpec = CARRIAGE_CATALOG[specId];
  const defaults = getDefaultCarriageConfig(specId);
  const seatOptions = baseSpec ? getSeatLayoutsForRole(baseSpec.role) : [];
  const defaultDepotMark = resolveDepotTrainmarkCode(defaultDepotStationId);

  const [bogieId, setBogieId] = useState<BogieTypeId>(initialConfig?.bogieId ?? defaults.bogieId);
  const [seatLayoutId, setSeatLayoutId] = useState<SeatLayoutId | undefined>(
    initialConfig?.seatLayoutId ?? defaults.seatLayoutId
  );
  const [facilityIds, setFacilityIds] = useState<CarriageFacilityId[]>(
    initialConfig?.facilityIds ?? defaults.facilityIds
  );
  const [trainmark, setTrainmark] = useState<string>(
    initialConfig?.trainmark ?? formatTrainmark(specId, 1, defaultDepotMark)
  );
  const [blueprintName, setBlueprintName] = useState<string>('');
  const [showBlueprintInput, setShowBlueprintInput] = useState(false);

  if (!baseSpec) return null;

  const draftConfig: CarriageCustomConfig = {
    bogieId,
    seatLayoutId,
    facilityIds,
    trainmark: trainmark.trim() || formatTrainmark(specId, 1, defaultDepotMark),
  };
  const effective = resolveEffectiveCarriageStats(baseSpec, draftConfig);
  const upgradeDelta = Math.max(0, effective.purchasePrice - baseSpec.purchasePrice);
  const customLivery = resolveCustomLivery(game, customLiveryId);

  const toggleFacility = (fid: CarriageFacilityId) => {
    sfx.click();
    setFacilityIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]
    );
  };

  const applyDepotCodeToTrainmark = (depotCode: string) => {
    sfx.click();
    const parts = trainmark.trim().split(/\s+/);
    if (parts.length >= 4) {
      setTrainmark(`${parts.slice(0, 4).join(' ')} ${depotCode}`);
    } else {
      setTrainmark(formatTrainmark(specId, 1, depotCode));
    }
  };

  const handleSaveBlueprint = () => {
    const cleanName = blueprintName.trim() || `${baseSpec.code} Kustom`;
    saveCoachBlueprint({
      id: `bp_${Date.now().toString(36)}`,
      name: cleanName,
      baseSpecId: specId,
      bogieId,
      seatLayoutId,
      facilityIds,
      livery,
      customLiveryId: customLiveryId ?? null,
      depotCode: trainmark.trim().split(/\s+/).at(-1) || defaultDepotMark,
    });
    setBlueprintName('');
    setShowBlueprintInput(false);
  };

  const handleJumpToResearch = () => {
    sfx.click();
    onClose();
    setActivePanel('research');
  };

  return (
    <div
      className="game-panel-backdrop"
      style={{ zIndex: 92 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Kustomisasi Gerbong ${baseSpec.code}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="game-panel"
        style={{ width: 'min(700px, 96vw)', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div className="game-panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sliders size={16} color="var(--cobalt)" />
            <span className="game-panel-title">Kustomisasi {baseSpec.code}</span>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Tutup Kustomisasi">
            <X size={16} />
          </button>
        </div>

        <div className="game-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Live Coach Preview + Summary Metrics */}
          <div
            className="game-card highlight"
            style={{
              padding: '10px 12px',
              background: 'linear-gradient(180deg, #f8fafc 0%, #e2e8f0 100%)',
              gap: 8,
            }}
          >
            <LiveryCoachPreviewSvg
              livery={livery}
              customLivery={customLivery}
              specId={specId}
              bogieId={bogieId}
              trainmark={draftConfig.trainmark}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {effective.seats > 0 && (
                  <span className="badge-tag mono" style={{ background: 'var(--cobalt-soft)', color: 'var(--cobalt)' }}>
                    {effective.seats} Kursi
                  </span>
                )}
                <span className="badge-tag mono" style={{ background: 'var(--emerald-soft)', color: 'var(--emerald)' }}>
                  Nyaman {effective.comfort}
                </span>
                <span className="badge-tag mono" style={{ background: 'var(--surface)', color: 'var(--ink)' }}>
                  Maks {effective.maxSpeedKmh} km/j
                </span>
                <span className="badge-tag mono" style={{ background: 'var(--surface)', color: 'var(--ink)' }}>
                  {effective.powerKw >= 0 ? `+${effective.powerKw}` : effective.powerKw} kW
                </span>
              </div>
              <PriceTag
                amount={effective.purchasePrice}
                suffix={upgradeDelta > 0 ? `+${Math.round(upgradeDelta / 1_000_000)}jt` : undefined}
                tone="price"
                size="xs"
              />
            </div>
          </div>

          {/* 1. Bogie Selector with Technical SVG Illustrations */}
          <div className="game-card" style={{ gap: 7 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
              JENIS BOGIE
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7 }}>
              {BOGIE_LIST.map((b) => {
                const unlocked = isBogieUnlocked(game, b.id);
                const selected = bogieId === b.id;
                const req = !unlocked ? getResearchRequirementForComponent(b.requiredComponentId) : null;
                return (
                  <button
                    key={b.id}
                    type="button"
                    className={`catalog-unit-card ${selected ? 'selected' : ''}`}
                    style={{
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 9px',
                      opacity: unlocked ? 1 : 0.65,
                      borderStyle: unlocked ? 'solid' : 'dashed',
                    }}
                    onClick={() => {
                      if (!unlocked) {
                        handleJumpToResearch();
                        return;
                      }
                      sfx.click();
                      setBogieId(b.id);
                    }}
                  >
                    <BogieIllustrationSvg bogieId={b.id} width={86} height={42} />
                    <div style={{ flex: 1, minWidth: 0, textAlign: 'left', display: 'grid', gap: 2 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <strong style={{ fontSize: 11.5 }}>{b.name}</strong>
                        {!unlocked ? (
                          <span className="badge-tag mono" style={{ background: '#ede9fe', color: '#6d28d9', fontSize: 8.5 }}>
                            <Lock size={8} /> R&amp;D
                          </span>
                        ) : b.priceDelta === 0 ? (
                          <PriceTag label="Standar" tone="free" size="xs" />
                        ) : (
                          <PriceTag amount={b.priceDelta} tone="cost" size="xs" />
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                        {unlocked
                          ? `${b.maxSpeedKmh} km/j · Nyaman +${b.comfortDelta} · ${b.suspensionLabel}`
                          : `Riset: ${req?.componentName ?? 'R&D'}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Seat Layout & Count Selector with Top-Down Floorplan SVG Illustrations */}
          {seatOptions.length > 0 && (
            <div className="game-card" style={{ gap: 7 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                SUSUNAN &amp; JUMLAH KURSI
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 7 }}>
                {seatOptions.map((s) => {
                  const unlocked = isSeatLayoutUnlocked(game, s.id);
                  const selected = seatLayoutId === s.id;
                  const req = !unlocked ? getResearchRequirementForComponent(s.requiredComponentId) : null;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`catalog-unit-card ${selected ? 'selected' : ''}`}
                      style={{
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        gap: 6,
                        padding: '8px 9px',
                        opacity: unlocked ? 1 : 0.65,
                        borderStyle: unlocked ? 'solid' : 'dashed',
                      }}
                      onClick={() => {
                        if (!unlocked) {
                          handleJumpToResearch();
                          return;
                        }
                        sfx.click();
                        setSeatLayoutId(s.id);
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        <SeatFloorplanSvg seatLayoutId={s.id} width={156} height={60} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <strong style={{ fontSize: 11 }}>{s.name}</strong>
                        {!unlocked ? (
                          <span className="badge-tag mono" style={{ background: '#ede9fe', color: '#6d28d9', fontSize: 8.5 }}>
                            <Lock size={8} /> R&amp;D
                          </span>
                        ) : s.priceDelta === 0 ? (
                          <PriceTag label="Standar" tone="free" size="xs" />
                        ) : (
                          <PriceTag amount={s.priceDelta} tone="cost" size="xs" />
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)', textAlign: 'left' }}>
                        {unlocked
                          ? `${s.seats} Kursi · Pola ${s.arrangement} · Nyaman +${s.comfortDelta}`
                          : `Riset: ${req?.componentName ?? 'R&D'}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Onboard Facilities with Schematic SVG Illustrations */}
          <div className="game-card" style={{ gap: 7 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
              FASILITAS KABIN
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
              {FACILITY_LIST.map((f) => {
                const unlocked = isFacilityUnlocked(game, f.id);
                const enabled = facilityIds.includes(f.id);
                const req = !unlocked ? getResearchRequirementForComponent(f.requiredComponentId) : null;
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`catalog-unit-card ${enabled && unlocked ? 'selected' : ''}`}
                    style={{
                      alignItems: 'center',
                      gap: 7,
                      padding: '6px 8px',
                      opacity: unlocked ? 1 : 0.62,
                      borderStyle: unlocked ? 'solid' : 'dashed',
                    }}
                    onClick={() => {
                      if (!unlocked) {
                        handleJumpToResearch();
                        return;
                      }
                      toggleFacility(f.id);
                    }}
                  >
                    <FacilityIllustrationSvg facilityId={f.id} size={38} />
                    <div style={{ flex: 1, minWidth: 0, textAlign: 'left', display: 'grid', gap: 2 }}>
                      <strong style={{ fontSize: 10.5 }}>{f.name}</strong>
                      <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                        {unlocked
                          ? `+${f.comfortDelta} Nyaman · ${f.powerDeltaKw} kW`
                          : req?.componentName ?? 'Terkunci R&D'}
                      </div>
                      {!unlocked ? (
                        <span className="badge-tag mono" style={{ background: '#ede9fe', color: '#6d28d9', fontSize: 8, width: 'fit-content' }}>
                          <FlaskConical size={8} /> R&amp;D
                        </span>
                      ) : (
                        <PriceTag amount={f.priceDelta} tone="cost" size="xs" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Trainmark Identity */}
          <div className="game-card" style={{ gap: 6 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
              TRAINMARK GERBONG
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="game-input mono"
                style={{ flex: '1 1 170px', fontWeight: 800, letterSpacing: '0.06em' }}
                value={trainmark}
                maxLength={20}
                onChange={(e) => setTrainmark(e.target.value.toUpperCase())}
                placeholder="K1 0 26 01 JAKK"
              />
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {DEPOT_CODE_PRESETS.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="game-btn mono"
                    style={{ padding: '4px 7px', fontSize: 9.5 }}
                    onClick={() => applyDepotCodeToTrainmark(code)}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Footer Actions + Blueprint Save */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {showBlueprintInput ? (
              <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                <input
                  className="game-input"
                  style={{ width: 175 }}
                  value={blueprintName}
                  maxLength={36}
                  onChange={(e) => setBlueprintName(e.target.value)}
                  placeholder={`Blueprint ${baseSpec.code}`}
                />
                <button type="button" className="game-btn primary" onClick={handleSaveBlueprint}>
                  Simpan
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="game-btn"
                style={{ fontSize: 10.5 }}
                onClick={() => {
                  sfx.click();
                  setShowBlueprintInput(true);
                }}
              >
                <BookmarkPlus size={12} /> Simpan Blueprint
              </button>
            )}

            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="game-btn" onClick={onClose}>
                Batal
              </button>
              <button
                type="button"
                className="game-btn primary"
                onClick={() => {
                  sfx.click();
                  onConfirm(draftConfig);
                  onClose();
                }}
              >
                <Check size={13} /> Pasang ke Rangkaian
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
