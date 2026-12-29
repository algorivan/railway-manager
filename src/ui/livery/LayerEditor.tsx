import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { isLiveryImageMissing } from '../../livery/imageStore';
import { createLayer, LAYER_KINDS, LIVERY_TEXT_MAX, MAX_LIVERY_LAYERS, PARAM_RANGES } from '../../livery/model';
import type { LiveryLayer } from '../../sim/types';

interface LayerEditorProps {
  layers: LiveryLayer[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** `mergeKey` groups the many steps of one drag into a single undo step */
  onChange: (layers: LiveryLayer[], mergeKey?: string) => void;
}

const formatParam = (param: string, value: number) =>
  param === 'tilt' ? `${value}°` : param === 'count' ? `${value}` : `${Math.round(value * 100)}%`;

export function LayerEditor({ layers, selectedId, onSelect, onChange }: LayerEditorProps) {
  const patch = (id: string, change: Partial<LiveryLayer>, mergeKey?: string) =>
    onChange(layers.map((l) => (l.id === id ? { ...l, ...change } : l)), mergeKey);
  const move = (index: number, by: number) => {
    const next = [...layers];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };

  if (!layers.length) return <p className="lv-empty">Belum ada lapisan.</p>;

  return (
    <ul className="lv-layers">
      {/* The topmost paint comes first, like in drawing apps */}
      {layers.map((_, i) => layers.length - 1 - i).map((index) => {
        const layer = layers[index];
        const kind = LAYER_KINDS[layer.kind];
        const open = layer.id === selectedId;
        const isPicture = layer.kind === 'image' || layer.kind === 'wrap';
        const name = layer.kind === 'text' && layer.text ? layer.text : kind.label;
        return (
          <li key={layer.id} className={`lv-layer${open ? ' is-open' : ''}${layer.hidden ? ' is-hidden' : ''}`}>
            <div className="lv-layer-head">
              <button
                type="button"
                className="lv-layer-name"
                aria-expanded={open}
                onClick={() => onSelect(open ? null : layer.id)}
              >
                {!isPicture && <span className="lv-dot" style={{ background: layer.color }} />}
                <span>{name}</span>
              </button>
              <button type="button" className="lv-icon" aria-label={`Naikkan ${name}`} disabled={index === layers.length - 1} onClick={() => move(index, 1)}>
                <ArrowUp size={15} />
              </button>
              <button type="button" className="lv-icon" aria-label={`Turunkan ${name}`} disabled={index === 0} onClick={() => move(index, -1)}>
                <ArrowDown size={15} />
              </button>
              <button type="button" className="lv-icon" aria-label={layer.hidden ? `Tampilkan ${name}` : `Sembunyikan ${name}`} aria-pressed={!layer.hidden} onClick={() => patch(layer.id, { hidden: !layer.hidden })}>
                {layer.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>

            {open && (
              <div className="lv-layer-body">
                {isPicture && layer.imageId && isLiveryImageMissing(layer.imageId) && (
                  <p className="lv-warning">Gambar tidak ada di perangkat ini. Impor ulang file livery atau gambarnya.</p>
                )}
                {layer.kind === 'text' && (
                  <input
                    className="game-input"
                    aria-label="Isi teks"
                    value={layer.text ?? ''}
                    maxLength={LIVERY_TEXT_MAX}
                    onChange={(e) => patch(layer.id, { text: e.target.value }, `${layer.id}:text`)}
                  />
                )}
                {!isPicture && (
                  <div className="lv-colors">
                    <ColorField label="Warna" value={layer.color} onChange={(color) => patch(layer.id, { color }, `${layer.id}:color`)} />
                    {kind.secondColor && (
                      <ColorField label="Dasar motif" value={layer.color2 ?? '#ffffff'} onChange={(color2) => patch(layer.id, { color2 }, `${layer.id}:color2`)} />
                    )}
                  </div>
                )}
                {kind.params.map((param) => {
                  const range = PARAM_RANGES[param];
                  return (
                    <Slider
                      key={param}
                      label={param === 'h' && (layer.kind === 'text' || layer.kind === 'image') ? 'Ukuran' : param === 'scale' && layer.kind === 'wave' ? 'Tinggi gelombang' : range.label}
                      text={formatParam(param, layer[param])}
                      min={range.min}
                      max={range.max}
                      step={range.step}
                      value={layer[param]}
                      onChange={(value) => patch(layer.id, { [param]: value }, `${layer.id}:${param}`)}
                    />
                  );
                })}
                <Slider
                  label="Kepekatan"
                  text={`${Math.round(layer.opacity * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={layer.opacity}
                  onChange={(opacity) => patch(layer.id, { opacity }, `${layer.id}:opacity`)}
                />
                <div className="lv-row">
                  {kind.flip && (
                    <button type="button" className="game-btn" aria-pressed={Boolean(layer.flip)} onClick={() => patch(layer.id, { flip: !layer.flip })}>
                      Balik arah
                    </button>
                  )}
                  <button
                    type="button"
                    className="game-btn"
                    disabled={layers.length >= MAX_LIVERY_LAYERS}
                    onClick={() => {
                      const { id: _id, ...rest } = layer;
                      const copy = createLayer(layer.kind, rest);
                      onChange([...layers.slice(0, index + 1), copy, ...layers.slice(index + 1)]);
                      onSelect(copy.id);
                    }}
                  >
                    <Copy size={13} /> Gandakan
                  </button>
                  <button type="button" className="game-btn lv-danger" onClick={() => onChange(layers.filter((l) => l.id !== layer.id))}>
                    <Trash2 size={13} /> Hapus
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="lv-color">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{label}</span>
    </label>
  );
}

function Slider({ label, text, onChange, ...input }: { label: string; text: string; min: number; max: number; step: number; value: number; onChange: (value: number) => void }) {
  return (
    <label className="lv-slider">
      <span>{label}</span>
      <output>{text}</output>
      <input type="range" className="game-slider" {...input} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
