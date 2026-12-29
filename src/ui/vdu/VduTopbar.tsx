import {
  ArrowLeft,
  ChevronRight,
  GitBranch,
  Info,
  Layers,
  Maximize2,
  Redo2,
  Save,
  Search,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { clamp } from './vduModel';
import type { Dispatch, SetStateAction } from 'react';
import type { Station } from '../../sim/types';
import type { StationVduLayout } from './useStationVduLayout';

interface VduTopbarProps {
  layout: StationVduLayout;
  zoom: number;
  setZoom: Dispatch<SetStateAction<number>>;
  setPan: Dispatch<SetStateAction<{ x: number; y: number }>>;
  stationPickerOpen: boolean;
  setStationPickerOpen: Dispatch<SetStateAction<boolean>>;
  stationSearch: string;
  setStationSearch: Dispatch<SetStateAction<string>>;
  infoOpen: boolean;
  setInfoOpen: Dispatch<SetStateAction<boolean>>;
  station: Station;
}

/** Baris atas: urutan stasiun, dek, zoom, dan simpan. */
export function VduTopbar({
  layout,
  zoom,
  setZoom,
  setPan,
  stationPickerOpen,
  setStationPickerOpen,
  stationSearch,
  setStationSearch,
  infoOpen,
  setInfoOpen,
  station,
}: VduTopbarProps) {
  const { allStationsSorted, hasUpperDeck, effectiveDeck, relativeSeq } = layout;
  const ed = useGameStore((s) => s.trackEditor);
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const closeStationVdu = useGameStore((s) => s.closeStationVdu);
  const setActiveEmplasemenDeck = useGameStore((s) => s.setActiveEmplasemenDeck);
  const undoTrackEdit = useGameStore((s) => s.undoTrackEdit);
  const redoTrackEdit = useGameStore((s) => s.redoTrackEdit);
  const saveMapOverridesToRepo = useGameStore((s) => s.saveMapOverridesToRepo);

  return (
    <header className="vdu-topbar">
      <div className="vdu-topbar-left">
        <button type="button" className="vdu-back-btn" onClick={closeStationVdu}>
          <ArrowLeft size={14} /> Peta
        </button>

        <div className="vdu-brand-pill">
          <span className="vdu-live-dot" />
          <span>MEJA VDU</span>
        </div>

        {/* Relative Corridor Station Sequence (Left -> Current -> Right + Branches) */}
        {relativeSeq && (
          <nav className="vdu-seq-strip" aria-label="Urutan Relatif Stasiun Koridor">
            {relativeSeq.leftChain.map((node) => (
              <span key={node.stationId} className="vdu-seq-item">
                <button
                  type="button"
                  className="vdu-seq-node"
                  title={node.name}
                  onClick={() => openStationVdu(node.stationId)}
                >
                  {node.code}
                </button>
                <ChevronRight size={11} className="vdu-seq-sep" />
              </span>
            ))}

            <button
              type="button"
              className="vdu-seq-node is-current"
              title={`${relativeSeq.current.name} — klik untuk cari stasiun lain`}
              onClick={() => setStationPickerOpen((v) => !v)}
            >
              <span className="vdu-st-dot" />
              <span>{relativeSeq.current.code}</span>
              <Search size={10} />
            </button>

            {relativeSeq.rightChain.map((node) => (
              <span key={node.stationId} className="vdu-seq-item">
                <ChevronRight size={11} className="vdu-seq-sep" />
                <button
                  type="button"
                  className="vdu-seq-node"
                  title={node.name}
                  onClick={() => openStationVdu(node.stationId)}
                >
                  {node.code}
                </button>
              </span>
            ))}

            {relativeSeq.branches.length > 0 && (
              <div className="vdu-seq-branches">
                <GitBranch size={11} className="vdu-seq-sep" />
                {relativeSeq.branches.map((br) => (
                  <button
                    key={br.stationId}
                    type="button"
                    className="vdu-seq-node is-branch"
                    title={`Cabang ${br.name}`}
                    onClick={() => openStationVdu(br.stationId)}
                  >
                    {br.code}
                  </button>
                ))}
              </div>
            )}
          </nav>
        )}

        {/* Multi-Level Deck Switcher (Manggarai & Kampung Bandan) */}
        {hasUpperDeck && (
          <div className="vdu-deck-switch">
            <button
              type="button"
              className={effectiveDeck === 'ground' ? 'is-active' : ''}
              onClick={() => setActiveEmplasemenDeck('ground')}
            >
              <Layers size={11} /> Lt. 1
            </button>
            <button
              type="button"
              className={effectiveDeck === 'upper' ? 'is-active' : ''}
              onClick={() => setActiveEmplasemenDeck('upper')}
            >
              <Layers size={11} /> Lt. 2
            </button>
          </div>
        )}
      </div>

      <div className="vdu-topbar-right">
        <div className="vdu-zoom-strip">
          <button
            type="button"
            className="vdu-top-icon"
            title="Perkecil"
            onClick={() => setZoom((z) => clamp(Number((z - 0.15).toFixed(2)), 0.55, 2.8))}
          >
            <ZoomOut size={13} />
          </button>
          <span className="vdu-zoom-pct mono">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="vdu-top-icon"
            title="Perbesar"
            onClick={() => setZoom((z) => clamp(Number((z + 0.15).toFixed(2)), 0.55, 2.8))}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="vdu-top-icon"
            title="Reset Tampilan"
            onClick={() => {
              setZoom(1.0);
              setPan({ x: 0, y: 0 });
            }}
          >
            <Maximize2 size={12} />
          </button>
        </div>

        <button
          type="button"
          className="vdu-top-icon"
          disabled={ed.undoStack.length === 0}
          title="Undo (Ctrl+Z)"
          onClick={undoTrackEdit}
        >
          <Undo2 size={13} />
        </button>
        <button
          type="button"
          className="vdu-top-icon"
          disabled={ed.redoStack.length === 0}
          title="Redo (Ctrl+Y)"
          onClick={redoTrackEdit}
        >
          <Redo2 size={13} />
        </button>

        <button
          type="button"
          className={`vdu-top-icon ${infoOpen ? 'is-active' : ''}`}
          title="Panduan Meja VDU"
          onClick={() => setInfoOpen((v) => !v)}
        >
          <Info size={13} />
        </button>

        {ed.devWritable && (
          <button
            type="button"
            className="vdu-save-cta"
            disabled={ed.savingToRepo}
            onClick={() => void saveMapOverridesToRepo()}
          >
            <Save size={13} /> {ed.savingToRepo ? 'Menyimpan' : 'Simpan'}
          </button>
        )}
      </div>

      {/* On-Demand Info Popover (per design.md non-wordy rule!) */}
      {infoOpen && (
        <div className="vdu-info-popover">
          <div className="vdu-info-head">
            <strong>Panduan Singkat Meja VDU</strong>
            <button type="button" className="vdu-opt-btn" onClick={() => setInfoOpen(false)}>
              <X size={12} />
            </button>
          </div>
          <ul>
            <li>
              <b>Pilih</b>: klik elemen untuk ubah, seret ujung jalur atau peron untuk ubah panjang, seret
              handle A/B untuk snap wesel.
            </li>
            <li>
              <b>+ Jalur</b>: pilih peran, atur panjang (55%–125%), ujung sambung, dan layanan lalu klik slot
              grid.
            </li>
            <li>
              <b>+ Wesel</b>: klik Titik Asal (A) lalu klik Titik Tujuan (B) dengan snap magnetik ujung jalur.
            </li>
            <li>
              <b>Klik Kanan</b> elemen untuk hapus cepat · <b>Scroll</b> zoom · <b>Shift+Drag</b> geser kanvas
              · <b>Esc</b> tutup.
            </li>
          </ul>
        </div>
      )}

      {/* Station Search Popover */}
      {stationPickerOpen && (
        <div className="vdu-station-popover">
          <input
            type="text"
            placeholder="Cari nama atau kode stasiun"
            value={stationSearch}
            autoFocus
            onChange={(e) => setStationSearch(e.target.value)}
          />
          <div className="vdu-station-popover-list">
            {allStationsSorted
              .filter((s) => {
                const q = stationSearch.trim().toLowerCase();
                if (!q) return true;
                return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
              })
              .slice(0, 40)
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={s.id === station.id ? 'is-current' : ''}
                  onClick={() => {
                    openStationVdu(s.id);
                    setStationPickerOpen(false);
                    setStationSearch('');
                  }}
                >
                  <span className="vdu-code-sq mono">{s.code}</span>
                  <span>{s.name}</span>
                </button>
              ))}
          </div>
        </div>
      )}
    </header>
  );
}
