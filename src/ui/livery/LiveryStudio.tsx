import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, Download, ImagePlus, Plus, Redo2, Save, Trash2, Undo2, Upload } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  addLiveryImage,
  getLiveryImageRevision,
  LiveryImageError,
  requestLiveryImages,
  subscribeLiveryImages,
} from '../../livery/imageStore';
import {
  downloadBlob,
  exportLiveryFile,
  importLiveryFile,
  LIVERY_FILE_EXTENSION,
  LiveryFileError,
  liveryFileName,
} from '../../livery/liveryFile';
import {
  createLayer,
  getLiveryRole,
  LAYER_KINDS,
  LIVERY_NAME_MAX,
  LIVERY_TEXT_MAX,
  MAX_LIVERY_LAYERS,
  MOTIF_KINDS,
  newLiveryId,
  resolveLiveryVariant,
  type LiveryRole,
} from '../../livery/model';
import { LIVERY_PRESETS } from '../../livery/presets';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import type { CustomLivery, GameState, LiveryLayer, LiveryVariant } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import '../../styles/livery.css';
import { ColorField, LayerEditor } from './LayerEditor';
import type { LiveryPreviewHandle, LiveryView } from './LiveryPreviewCanvas';
import { LiveryThumbnail } from './LiveryThumbnail';
import { useLiveryDraft } from './useLiveryDraft';

const LiveryPreviewCanvas = lazy(() => import('./LiveryPreviewCanvas'));

type Tab = 'preset' | 'layers' | 'fleet';
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'preset', label: 'Desain' },
  { id: 'layers', label: 'Lapisan' },
  { id: 'fleet', label: 'Pasang' },
];
const ROLES: ReadonlyArray<{ id: LiveryRole; label: string }> = [
  { id: 'coach', label: 'Kereta' },
  { id: 'loco', label: 'Lokomotif' },
  { id: 'krl', label: 'KRL' },
];
const VIEWS: ReadonlyArray<{ id: LiveryView; label: string }> = [
  { id: 'left', label: 'Kiri' },
  { id: 'right', label: 'Kanan' },
  { id: 'front', label: 'Depan' },
];
/** These wagons have no walls to paint. */
const WITHOUT_WALLS = new Set(['GD_FLAT', 'KKW_TANK']);
const VEHICLES: Record<LiveryRole, Array<{ id: string; name: string }>> = { coach: [], loco: [], krl: [] };
for (const spec of [...Object.values(LOCO_CATALOG), ...Object.values(CARRIAGE_CATALOG)]) {
  if (!WITHOUT_WALLS.has(spec.id)) VEHICLES[getLiveryRole(spec.id)].push({ id: spec.id, name: spec.name });
}
const DEFAULT_VEHICLE: Record<LiveryRole, string> = { coach: 'K1_EXEC', loco: 'CC206', krl: 'KRL_CLI_TC' };

function newLivery(game: GameState): CustomLivery {
  const { primaryColor, accentColor, name, code } = game.company;
  const primary = /^#[0-9a-f]{6}$/i.test(primaryColor) ? primaryColor : '#0064ad';
  const accent = /^#[0-9a-f]{6}$/i.test(accentColor) ? accentColor : '#f37021';
  return {
    id: newLiveryId(),
    name: `${code} Livery ${(game.customLiveries?.length ?? 0) + 1}`,
    primaryStripe: primary,
    accentStripe: accent,
    pattern: 'none',
    ...LIVERY_PRESETS[1].build(primary, accent, name.toUpperCase().slice(0, LIVERY_TEXT_MAX)),
  };
}

/** Old liveries get real layers when they are opened, so that everything in them can be edited. */
const withLayers = (livery: CustomLivery): CustomLivery =>
  livery.layers ? livery : { ...livery, layers: resolveLiveryVariant(livery, 'coach').layers };

export function LiveryStudio() {
  const game = useGameStore((s) => s.game);
  return game ? <Studio game={game} /> : null;
}

function Studio({ game }: { game: GameState }) {
  const trainId = useGameStore((s) => s.liveryStudio?.trainId ?? null);
  const close = useGameStore((s) => s.closeLiveryStudio);
  const saveCustomLivery = useGameStore((s) => s.saveCustomLivery);
  const deleteCustomLivery = useGameStore((s) => s.deleteCustomLivery);
  const pushToast = useGameStore((s) => s.pushToast);

  const train = trainId ? game.trainsets[trainId] : undefined;
  const liveries = game.customLiveries ?? [];
  const draft = useLiveryDraft(() => {
    const worn = liveries.find((l) => l.id === train?.customLiveryId) ?? (train ? undefined : liveries[0]);
    return worn ? { livery: withLayers(worn), saved: true } : { livery: newLivery(game), saved: false };
  });
  const { livery, change } = draft;

  const [tab, setTab] = useState<Tab>('preset');
  const [role, setRole] = useState<LiveryRole>('coach');
  const [vehicles, setVehicles] = useState<Record<LiveryRole, string>>(() => {
    const picked = { ...DEFAULT_VEHICLE };
    // Show the vehicles of the trainset that the player came from
    for (const id of train ? [...train.carriageSpecIds].reverse().concat(train.locoSpecId) : []) {
      if (!WITHOUT_WALLS.has(id)) picked[getLiveryRole(id)] = id;
    }
    return picked;
  });
  const [view, setView] = useState<LiveryView>('right');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedLayer, setSelectedLayer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** An action that would throw away unsaved changes, waiting for the player's answer */
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const previewRef = useRef<LiveryPreviewHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const stickerInput = useRef<HTMLInputElement>(null);
  const wrapInput = useRef<HTMLInputElement>(null);

  const imageRevision = useSyncExternalStore(subscribeLiveryImages, getLiveryImageRevision, getLiveryImageRevision);
  useEffect(() => {
    requestLiveryImages(livery);
  }, [livery]);
  useEffect(() => {
    liveries.forEach(requestLiveryImages);
  }, [liveries]);

  const followsCoach = role !== 'coach' && !livery[role];
  const variant = useMemo(() => resolveLiveryVariant(livery, role), [livery, role]);
  const isSaved = liveries.some((l) => l.id === livery.id);

  /** Vehicles without their own paint share the design of the coaches, so editing there edits both. */
  const changeVariant = (update: (variant: LiveryVariant) => LiveryVariant, mergeKey?: string) =>
    change((current) => {
      const next = update(resolveLiveryVariant(current, role));
      return role !== 'coach' && current[role] ? { ...current, [role]: next } : { ...current, ...next };
    }, mergeKey);
  const setLayers = (layers: LiveryLayer[], mergeKey?: string) =>
    changeVariant((v) => ({ ...v, layers }), mergeKey);
  const addLayer = (layer: LiveryLayer) => {
    changeVariant((v) => ({ ...v, layers: [...v.layers, layer].slice(0, MAX_LIVERY_LAYERS) }));
    setSelectedLayer(layer.id);
    setTab('layers');
  };

  const guard = (action: () => void) => {
    if (draft.touched) setPending(() => action);
    else action();
  };
  const requestClose = () => guard(close);
  const closeRef = useRef(requestClose);
  closeRef.current = () => {
    if (pending) setPending(null);
    else requestClose();
  };
  const historyRef = useRef(draft);
  historyRef.current = draft;
  useEffect(() => {
    const onBack = () => closeRef.current();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRef.current();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) {
        e.preventDefault();
        if (e.shiftKey) historyRef.current.redo();
        else historyRef.current.undo();
      }
    };
    window.addEventListener('livery-studio-back', onBack);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('livery-studio-back', onBack);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const save = () => {
    saveCustomLivery(livery);
    draft.markSaved();
  };
  const open = (next: CustomLivery, saved: boolean) => {
    draft.load(next, saved);
    setSelectedLayer(null);
    setConfirmDelete(false);
  };

  /** Runs a file action and turns its failure into a message; the design stays as it was. */
  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      try {
        await action();
      } catch (error) {
        const known = error instanceof LiveryFileError || error instanceof LiveryImageError;
        pushToast({ title: 'Berkas gagal diproses', message: known ? error.message : 'Coba lagi dengan berkas lain.', tone: 'danger' });
      } finally {
        setBusy(false);
      }
    },
    [pushToast]
  );
  const importLivery = (file: File) =>
    run(async () => {
      const imported = withLayers(await importLiveryFile(file));
      guard(() => open(imported, false));
    });
  const importPicture = (file: File, kind: 'image' | 'wrap') =>
    run(async () => {
      const imageId = await addLiveryImage(file);
      addLayer(createLayer(kind, { imageId }));
    });
  const downloadTemplate = () =>
    run(async () => {
      const blob = await previewRef.current?.captureTemplate();
      if (!blob) throw new LiveryImageError('Templat belum siap. Tunggu model selesai dimuat.');
      downloadBlob(blob, liveryFileName(`templat ${vehicles[role]}`, '.png'));
    });
  const pickFile = (handler: (file: File) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handler(file);
  };

  const layersFull = variant.layers.length >= MAX_LIVERY_LAYERS;
  const companyName = game.company.name.toUpperCase().slice(0, LIVERY_TEXT_MAX);

  return (
    <div className="lv-studio" role="dialog" aria-modal="true" aria-label="Studio livery">
      <header className="lv-header">
        <button type="button" className="lv-icon" aria-label="Kembali" onClick={requestClose}>
          <ArrowLeft size={18} />
        </button>
        <input
          className="game-input lv-name"
          aria-label="Nama livery"
          value={livery.name}
          maxLength={LIVERY_NAME_MAX}
          onChange={(e) => {
            const name = e.target.value;
            change((l) => ({ ...l, name }), 'name');
          }}
        />
        <button type="button" className="lv-icon" aria-label="Urungkan" disabled={!draft.canUndo} onClick={draft.undo}>
          <Undo2 size={17} />
        </button>
        <button type="button" className="lv-icon" aria-label="Ulangi" disabled={!draft.canRedo} onClick={draft.redo}>
          <Redo2 size={17} />
        </button>
        <button type="button" className="game-btn primary" disabled={!draft.dirty} onClick={save}>
          <Save size={14} /> Simpan
        </button>
      </header>

      {pending && (
        <div className="lv-confirm" role="alertdialog" aria-label="Perubahan belum disimpan">
          <span>Perubahan belum disimpan.</span>
          <button type="button" className="game-btn" onClick={() => setPending(null)}>Batal</button>
          <button type="button" className="game-btn lv-danger" onClick={() => { setPending(null); pending(); }}>Buang</button>
          <button type="button" className="game-btn primary" onClick={() => { save(); setPending(null); pending(); }}>Simpan</button>
        </div>
      )}

      <div className="lv-main">
        <section className="lv-stage" aria-label="Pratinjau">
          <Suspense fallback={null}>
            <LiveryPreviewCanvas
              ref={previewRef}
              specId={vehicles[role]}
              role={role}
              variant={variant}
              view={view}
              imageRevision={imageRevision}
              onLoadStateChange={setLoadState}
            />
          </Suspense>
          {loadState !== 'ready' && (
            <div className="lv-stage-note">{loadState === 'loading' ? 'Memuat model…' : 'Model gagal dimuat.'}</div>
          )}
          <div className="lv-stage-bar">
            <div className="lv-segment" role="group" aria-label="Jenis kendaraan">
              {ROLES.map((r) => (
                <button key={r.id} type="button" aria-pressed={role === r.id} onClick={() => { sfx.click(); setRole(r.id); setSelectedLayer(null); }}>
                  {r.label}
                </button>
              ))}
            </div>
            <select
              className="game-select lv-vehicle"
              aria-label="Model kendaraan"
              value={vehicles[role]}
              onChange={(e) => {
                const id = e.target.value;
                setVehicles((v) => ({ ...v, [role]: id }));
              }}
            >
              {VEHICLES[role].map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <div className="lv-segment" role="group" aria-label="Sisi yang dilihat">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => { sfx.click(); setView(v.id); }}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <aside className="lv-panel">
          <div className="lv-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { sfx.click(); setTab(t.id); }}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="lv-scroll" role="tabpanel">
            {tab !== 'fleet' && role !== 'coach' && (
              <label className="lv-switch">
                <input
                  type="checkbox"
                  checked={!followsCoach}
                  onChange={(e) => {
                    const own = e.target.checked;
                    change((l) => {
                      const next = { ...l };
                      if (own) next[role] = resolveLiveryVariant(l, role);
                      else delete next[role];
                      return next;
                    });
                  }}
                />
                <span>Desain khusus {role === 'loco' ? 'lokomotif' : 'KRL'}</span>
              </label>
            )}

            {tab === 'preset' && (
              <>
                <h3>Koleksi</h3>
                <div className="lv-cards">
                  {liveries.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="lv-card"
                      aria-pressed={item.id === livery.id}
                      onClick={() => item.id !== livery.id && guard(() => open(withLayers(item), true))}
                    >
                      <LiveryThumbnail variant={resolveLiveryVariant(item, 'coach')} />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
                <div className="lv-row">
                  <button type="button" className="game-btn" onClick={() => guard(() => open(newLivery(game), false))}>
                    <Plus size={13} /> Baru
                  </button>
                  <button type="button" className="game-btn" disabled={busy} onClick={() => fileInput.current?.click()}>
                    <Upload size={13} /> Impor
                  </button>
                  <button
                    type="button"
                    className="game-btn"
                    disabled={busy}
                    onClick={() => run(async () => downloadBlob(await exportLiveryFile(livery), liveryFileName(livery.name, LIVERY_FILE_EXTENSION)))}
                  >
                    <Download size={13} /> Ekspor
                  </button>
                  {isSaved && (
                    <button
                      type="button"
                      className="game-btn lv-danger"
                      onClick={() => {
                        if (!confirmDelete) {
                          setConfirmDelete(true);
                          return;
                        }
                        deleteCustomLivery(livery.id);
                        const rest = liveries.filter((l) => l.id !== livery.id);
                        if (rest[0]) open(withLayers(rest[0]), true);
                        else open(newLivery(game), false);
                      }}
                      onBlur={() => setConfirmDelete(false)}
                    >
                      <Trash2 size={13} /> {confirmDelete ? 'Yakin hapus' : 'Hapus'}
                    </button>
                  )}
                </div>

                <h3>Preset</h3>
                <div className="lv-colors">
                  <ColorField label="Warna utama" value={livery.primaryStripe} onChange={(primaryStripe) => change((l) => ({ ...l, primaryStripe }), 'primary')} />
                  <ColorField label="Aksen" value={livery.accentStripe} onChange={(accentStripe) => change((l) => ({ ...l, accentStripe }), 'accent')} />
                </div>
                <div className="lv-cards">
                  {LIVERY_PRESETS.map((preset) => {
                    const build = () => preset.build(livery.primaryStripe, livery.accentStripe, companyName);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className="lv-card"
                        onClick={() => {
                          sfx.click();
                          changeVariant(build);
                          setSelectedLayer(null);
                        }}
                      >
                        <PresetThumbnail presetId={preset.id} primary={livery.primaryStripe} accent={livery.accentStripe} name={companyName} role={role} />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'layers' && (
              <>
                <h3>Dasar</h3>
                <div className="lv-colors">
                  <ColorField label="Bodi" value={variant.bodyColor} onChange={(bodyColor) => changeVariant((v) => ({ ...v, bodyColor }), 'body')} />
                  <ColorField label="Atap" value={variant.roofColor} onChange={(roofColor) => changeVariant((v) => ({ ...v, roofColor }), 'roof')} />
                </div>
                <div className="lv-segment" role="group" aria-label="Bahan">
                  {([['painted', 'Cat'], ['stainless', 'Stainless']] as const).map(([finish, label]) => (
                    <button key={finish} type="button" aria-pressed={variant.finish === finish} onClick={() => changeVariant((v) => ({ ...v, finish }))}>
                      {label}
                    </button>
                  ))}
                </div>

                <h3>
                  Lapisan <span className="lv-count">{variant.layers.length} dari {MAX_LIVERY_LAYERS}</span>
                </h3>
                <LayerEditor layers={variant.layers} selectedId={selectedLayer} onSelect={setSelectedLayer} onChange={setLayers} />

                <h3>Tambah motif</h3>
                <div className="lv-row">
                  {MOTIF_KINDS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className="game-btn"
                      disabled={layersFull}
                      onClick={() =>
                        addLayer(
                          createLayer(kind, {
                            color: livery.primaryStripe,
                            ...(LAYER_KINDS[kind].secondColor ? { color2: livery.accentStripe } : {}),
                            ...(kind === 'text' ? { text: companyName } : {}),
                          })
                        )
                      }
                    >
                      {LAYER_KINDS[kind].label}
                    </button>
                  ))}
                </div>

                <h3>Gambar sendiri</h3>
                <div className="lv-row">
                  <button type="button" className="game-btn" disabled={busy || layersFull} onClick={() => stickerInput.current?.click()}>
                    <ImagePlus size={13} /> Stiker
                  </button>
                  <button type="button" className="game-btn" disabled={busy || loadState !== 'ready'} onClick={downloadTemplate}>
                    <Download size={13} /> Unduh templat
                  </button>
                  <button type="button" className="game-btn" disabled={busy || layersFull} onClick={() => wrapInput.current?.click()}>
                    <Upload size={13} /> Pasang templat
                  </button>
                </div>
                <p className="lv-hint">Templat: baris atas sisi kiri, baris bawah sisi kanan.</p>
              </>
            )}

            {tab === 'fleet' && <FleetTab game={game} livery={livery} dirty={draft.dirty} trainId={trainId} onSave={save} />}
          </div>
        </aside>
      </div>

      <input ref={fileInput} type="file" hidden accept={`${LIVERY_FILE_EXTENSION},application/json`} onChange={pickFile(importLivery)} />
      <input ref={stickerInput} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={pickFile((f) => importPicture(f, 'image'))} />
      <input ref={wrapInput} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={pickFile((f) => importPicture(f, 'wrap'))} />
    </div>
  );
}

function PresetThumbnail({ presetId, primary, accent, name, role }: { presetId: string; primary: string; accent: string; name: string; role: LiveryRole }) {
  const variant = useMemo(
    () => LIVERY_PRESETS.find((p) => p.id === presetId)!.build(primary, accent, name),
    [presetId, primary, accent, name]
  );
  return <LiveryThumbnail variant={variant} role={role} />;
}

function FleetTab({ game, livery, dirty, trainId, onSave }: { game: GameState; livery: CustomLivery; dirty: boolean; trainId: string | null; onSave: () => void }) {
  const applyLiveryToTrainsets = useGameStore((s) => s.applyLiveryToTrainsets);
  const setCompanyLivery = useGameStore((s) => s.setCompanyLivery);
  const trains = useMemo(() => Object.values(game.trainsets), [game.trainsets]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(trainId ? [trainId] : []));
  const names = new Map((game.customLiveries ?? []).map((l) => [l.id, l.name]));
  const all = trains.length > 0 && picked.size === trains.length;

  return (
    <>
      <label className="lv-switch">
        <input
          type="checkbox"
          checked={game.companyLiveryId === livery.id}
          onChange={(e) => {
            const on = e.target.checked;
            if (on && dirty) onSave();
            setCompanyLivery(on ? livery.id : null);
          }}
        />
        <span>Pakai untuk kereta baru</span>
      </label>
      <h3>Rangkaian</h3>
      {trains.length === 0 ? (
        <p className="lv-empty">Belum ada rangkaian.</p>
      ) : (
        <>
          <label className="lv-switch">
            <input type="checkbox" checked={all} onChange={() => setPicked(new Set(all ? [] : trains.map((t) => t.id)))} />
            <span>Pilih semua</span>
          </label>
          <ul className="lv-trains">
            {trains.map((t) => (
              <li key={t.id}>
                <label className="lv-switch">
                  <input
                    type="checkbox"
                    checked={picked.has(t.id)}
                    onChange={() => {
                      const next = new Set(picked);
                      if (!next.delete(t.id)) next.add(t.id);
                      setPicked(next);
                    }}
                  />
                  <span>{t.name}</span>
                  <small>{(t.customLiveryId && names.get(t.customLiveryId)) || 'Cat pabrik'}</small>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="lv-row lv-actions">
        <button type="button" className="game-btn" disabled={!picked.size} onClick={() => applyLiveryToTrainsets([...picked], null)}>
          Cat pabrik
        </button>
        <button
          type="button"
          className="game-btn primary"
          disabled={!picked.size}
          onClick={() => {
            if (dirty) onSave();
            applyLiveryToTrainsets([...picked], livery.id);
          }}
        >
          {dirty ? 'Simpan dan pasang' : 'Pasang'}
        </button>
      </div>
    </>
  );
}
