import { useState } from 'react';
import { Check, Palette, Plus, Trash2, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  DEFAULT_LIVERY_LIST,
  DEFAULT_LIVERY_PRESETS,
} from '../sim/carriageCustomization';
import type {
  CustomLivery,
  GameState,
  LiveryPattern,
  LiveryStyle,
} from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { LiveryCoachPreviewSvg } from './CoachPartIllustrations';

const PATTERN_OPTIONS: Array<{ id: LiveryPattern; label: string }> = [
  { id: 'none', label: 'Polos' },
  { id: 'classic', label: 'Garis Klasik' },
  { id: 'double', label: 'Garis Ganda' },
  { id: 'diagonal', label: 'Selendang' },
  { id: 'wave', label: 'Gelombang' },
];

const QUICK_PALETTES: Array<{
  label: string;
  bodyColor: string;
  roofColor: string;
  primaryStripe: string;
  accentStripe: string;
  pattern: LiveryPattern;
  finish: 'painted' | 'stainless';
}> = [
  {
    label: 'New Gen Biru',
    bodyColor: '#d2d7db',
    roofColor: '#a4adb3',
    primaryStripe: '#4e97e6',
    accentStripe: '#1f6fcb',
    pattern: 'double',
    finish: 'stainless',
  },
  {
    label: 'New Gen Ungu',
    bodyColor: '#d3d8dc',
    roofColor: '#a5aeb4',
    primaryStripe: '#8e2a8c',
    accentStripe: '#5f1a62',
    pattern: 'double',
    finish: 'stainless',
  },
  {
    label: 'Nusantara Biru',
    bodyColor: '#f8fafc',
    roofColor: '#475569',
    primaryStripe: '#0064ad',
    accentStripe: '#f37021',
    pattern: 'wave',
    finish: 'painted',
  },
  {
    label: 'Argo Emerald',
    bodyColor: '#eef2f6',
    roofColor: '#334155',
    primaryStripe: '#0f766e',
    accentStripe: '#d97706',
    pattern: 'diagonal',
    finish: 'stainless',
  },
  {
    label: 'Merah Putih',
    bodyColor: '#ffffff',
    roofColor: '#475569',
    primaryStripe: '#dc2626',
    accentStripe: '#f59e0b',
    pattern: 'classic',
    finish: 'painted',
  },
  {
    label: 'PJKA Krem',
    bodyColor: '#f5ebd6',
    roofColor: '#57534e',
    primaryStripe: '#1e3a8a',
    accentStripe: '#b91c1c',
    pattern: 'double',
    finish: 'painted',
  },
];

export function LiveryEditorModal({
  game,
  initialLivery,
  initialCustomLiveryId,
  previewSpecId = 'K1_EXEC',
  previewTrainmark = 'K1 0 26 01 JAKK',
  onApply,
  onClose,
}: {
  game: GameState;
  initialLivery: LiveryStyle;
  initialCustomLiveryId?: string | null;
  previewSpecId?: string;
  previewTrainmark?: string;
  onApply: (livery: LiveryStyle, customLiveryId: string | null) => void;
  onClose: () => void;
}) {
  const saveCustomLivery = useGameStore((s) => s.saveCustomLivery);
  const deleteCustomLivery = useGameStore((s) => s.deleteCustomLivery);

  const customLiveries = game.customLiveries ?? [];
  const [mode, setMode] = useState<'default' | 'custom'>(
    initialCustomLiveryId ? 'custom' : 'default'
  );
  const [selectedDefault, setSelectedDefault] = useState<LiveryStyle>(initialLivery);
  const [selectedCustomId, setSelectedCustomId] = useState<string | null>(
    initialCustomLiveryId ?? customLiveries[0]?.id ?? null
  );

  const initialCustomObj = customLiveries.find((c) => c.id === initialCustomLiveryId);
  const [draft, setDraft] = useState<CustomLivery>(() =>
    initialCustomObj
      ? { ...initialCustomObj }
      : {
          id: `liv_${Date.now().toString(36)}`,
          name: `${game.company.code} Ekspres`,
          bodyColor: '#f8fafc',
          roofColor: '#475569',
          primaryStripe: game.company.primaryColor || '#0064ad',
          accentStripe: game.company.accentColor || '#f37021',
          pattern: 'diagonal',
          finish: 'painted',
          operatorText: game.company.name.slice(0, 22),
          trainmarkColor: '#0f172a',
        }
  );

  const activeCustomPreview =
    mode === 'custom' ? draft : null;
  const activeDefaultPreview =
    mode === 'default' ? selectedDefault : draft.finish === 'stainless' ? 'stainless' : 'modern';

  const handleSelectSavedCustom = (item: CustomLivery) => {
    sfx.click();
    setSelectedCustomId(item.id);
    setDraft({ ...item });
  };

  const handleNewCustom = () => {
    sfx.click();
    const freshId = `liv_${Date.now().toString(36)}`;
    setSelectedCustomId(freshId);
    setDraft({
      id: freshId,
      name: `${game.company.code} Corak ${customLiveries.length + 1}`,
      bodyColor: '#f8fafc',
      roofColor: '#475569',
      primaryStripe: game.company.primaryColor || '#0064ad',
      accentStripe: game.company.accentColor || '#f37021',
      pattern: 'classic',
      finish: 'painted',
      operatorText: game.company.name.slice(0, 22),
      trainmarkColor: '#0f172a',
    });
  };

  const handleSaveCustomOnly = () => {
    saveCustomLivery(draft);
    setSelectedCustomId(draft.id);
  };

  const handleConfirmApply = () => {
    sfx.click();
    if (mode === 'default') {
      onApply(selectedDefault, null);
    } else {
      saveCustomLivery(draft);
      const fallbackStyle: LiveryStyle = draft.finish === 'stainless' ? 'stainless' : 'modern';
      onApply(fallbackStyle, draft.id);
    }
    onClose();
  };

  return (
    <div
      className="game-panel-backdrop"
      style={{ zIndex: 92 }}
      role="dialog"
      aria-modal="true"
      aria-label="Editor Livery Kereta"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="game-panel"
        style={{ width: 'min(640px, 95vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div className="game-panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Palette size={16} color="var(--cobalt)" />
            <span className="game-panel-title">Editor Livery</span>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Tutup Editor Livery">
            <X size={16} />
          </button>
        </div>

        <div className="game-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Live SVG Elevation Preview */}
          <div
            className="game-card highlight"
            style={{
              padding: '10px 12px',
              background: 'linear-gradient(180deg, #f8fafc 0%, #e2e8f0 100%)',
              alignItems: 'center',
            }}
          >
            <LiveryCoachPreviewSvg
              livery={activeDefaultPreview}
              customLivery={activeCustomPreview}
              specId={previewSpecId}
              trainmark={previewTrainmark}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: 10.5 }}>
              <span className="badge-tag mono" style={{ background: 'var(--cobalt-soft)', color: 'var(--cobalt)' }}>
                {mode === 'default'
                  ? DEFAULT_LIVERY_PRESETS[selectedDefault].label
                  : draft.name || 'Livery Kustom'}
              </span>
              <span className="badge-tag mono" style={{ background: 'var(--surface)', color: 'var(--ink)' }}>
                {previewTrainmark}
              </span>
            </div>
          </div>

          {/* Mode Tabs: Default vs Custom */}
          <div className="tab-strip" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              type="button"
              className={`tab-btn ${mode === 'default' ? 'active' : ''}`}
              onClick={() => {
                sfx.click();
                setMode('default');
              }}
            >
              Livery Bawaan
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'custom' ? 'active' : ''}`}
              onClick={() => {
                sfx.click();
                setMode('custom');
              }}
            >
              Custom Livery ({customLiveries.length})
            </button>
          </div>

          {mode === 'default' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {DEFAULT_LIVERY_LIST.map((preset) => {
                const isSelected = selectedDefault === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`game-card ${isSelected ? 'highlight' : ''}`}
                    style={{
                      textAlign: 'left',
                      cursor: 'pointer',
                      padding: '8px 10px',
                      border: `1.5px solid ${isSelected ? 'var(--cobalt)' : 'var(--rule-soft)'}`,
                      gap: 6,
                    }}
                    onClick={() => {
                      sfx.click();
                      setSelectedDefault(preset.id);
                    }}
                  >
                    <LiveryCoachPreviewSvg
                      livery={preset.id}
                      specId={previewSpecId}
                      trainmark={previewTrainmark}
                      height={62}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 11.5, color: 'var(--ink)' }}>{preset.label}</strong>
                      {isSelected && <Check size={14} color="var(--cobalt)" />}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Saved Custom Liveries Strip */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="game-btn"
                  style={{ padding: '4px 8px', fontSize: 10.5 }}
                  onClick={handleNewCustom}
                >
                  <Plus size={12} /> Baru
                </button>
                {customLiveries.map((item) => {
                  const active = selectedCustomId === item.id;
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 7px',
                        borderRadius: 7,
                        border: `1.5px solid ${active ? 'var(--cobalt)' : 'var(--rule-soft)'}`,
                        background: active ? 'var(--cobalt-soft)' : 'var(--surface)',
                      }}
                    >
                      <button
                        type="button"
                        style={{
                          all: 'unset',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 10.5,
                          fontWeight: 700,
                        }}
                        onClick={() => handleSelectSavedCustom(item)}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 3,
                            background: item.primaryStripe,
                            border: '1px solid rgba(15,23,42,0.2)',
                          }}
                        />
                        {item.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${item.name}`}
                        style={{
                          all: 'unset',
                          cursor: 'pointer',
                          color: 'var(--vermilion)',
                          display: 'inline-flex',
                          padding: 2,
                        }}
                        onClick={() => deleteCustomLivery(item.id)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Quick Inspiration Palettes */}
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {QUICK_PALETTES.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    className="game-btn"
                    style={{ padding: '3px 7px', fontSize: 10 }}
                    onClick={() => {
                      sfx.click();
                      setDraft((prev) => ({
                        ...prev,
                        bodyColor: qp.bodyColor,
                        roofColor: qp.roofColor,
                        primaryStripe: qp.primaryStripe,
                        accentStripe: qp.accentStripe,
                        pattern: qp.pattern,
                        finish: qp.finish,
                      }));
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        background: qp.primaryStripe,
                        display: 'inline-block',
                      }}
                    />
                    {qp.label}
                  </button>
                ))}
              </div>

              {/* Name & Operator Text */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', marginBottom: 3 }}>
                    NAMA LIVERY
                  </div>
                  <input
                    className="game-input"
                    value={draft.name}
                    maxLength={32}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Contoh: Argo Nusantara"
                  />
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', marginBottom: 3 }}>
                    TEKS OPERATOR
                  </div>
                  <input
                    className="game-input"
                    value={draft.operatorText ?? ''}
                    maxLength={24}
                    onChange={(e) => setDraft({ ...draft, operatorText: e.target.value })}
                    placeholder="Contoh: PT SEPUR JAYA"
                  />
                </div>
              </div>

              {/* Color Pickers */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                {(
                  [
                    { key: 'bodyColor', label: 'Bodi' },
                    { key: 'roofColor', label: 'Atap' },
                    { key: 'primaryStripe', label: 'Garis 1' },
                    { key: 'accentStripe', label: 'Garis 2' },
                  ] as const
                ).map(({ key, label }) => (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      padding: '5px 8px',
                      borderRadius: 7,
                      border: '1px solid var(--rule-soft)',
                      background: 'var(--surface)',
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{label}</span>
                    <input
                      type="color"
                      value={draft[key]}
                      onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                      style={{ width: 22, height: 22, border: 'none', padding: 0, background: 'none', cursor: 'pointer' }}
                    />
                  </label>
                ))}
              </div>

              {/* Stripe Pattern & Finish */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', marginBottom: 4 }}>
                    POLA GARIS
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {PATTERN_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`game-btn${draft.pattern === p.id ? ' primary' : ''}`}
                        style={{ padding: '4px 8px', fontSize: 10 }}
                        onClick={() => {
                          sfx.click();
                          setDraft({ ...draft, pattern: p.id });
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', marginBottom: 4 }}>
                    MATERIAL
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {(
                      [
                        { id: 'painted', label: 'Cat' },
                        { id: 'stainless', label: 'Stainless' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`game-btn${draft.finish === f.id ? ' primary' : ''}`}
                        style={{ padding: '4px 8px', fontSize: 10 }}
                        onClick={() => {
                          sfx.click();
                          setDraft({ ...draft, finish: f.id });
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 4 }}>
            {mode === 'custom' ? (
              <button
                type="button"
                className="game-btn"
                style={{ fontSize: 11 }}
                onClick={handleSaveCustomOnly}
              >
                Simpan Koleksi
              </button>
            ) : (
              <span />
            )}
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="game-btn" onClick={onClose}>
                Batal
              </button>
              <button type="button" className="game-btn primary" onClick={handleConfirmApply}>
                <Check size={13} /> Terapkan Livery
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
