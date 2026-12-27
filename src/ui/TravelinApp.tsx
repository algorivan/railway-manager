import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  ChevronLeft,
  Clock,
  Eye,
  MapPin,
  Plus,
  Settings2,
  Ticket,
  TrainFront,
  Utensils,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatSimClock } from '../sim/engine';
import {
  getTravelinPopularPairs,
  searchTravelinTickets,
  type TravelinClassFilter,
  type TravelinClassKey,
  type TravelinTicketResult,
} from '../sim/travelinSearch';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahExact } from './format';
import { SearchableSelect } from './SearchableSelect';

const CLASS_FILTERS: Array<{ id: TravelinClassFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'executive', label: 'Eksekutif' },
  { id: 'luxury', label: 'Luxury' },
];

export function TravelinApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);

  const unlockedStations = useMemo(
    () =>
      Object.values(game.stations)
        .filter((st) => st.unlocked && !st.isJunctionNode && !st.isDepotOnly)
        .sort((a, b) => {
          const rank = (c: string) => (c === 'besar' ? 0 : c === 'menengah' ? 1 : 2);
          const d = rank(a.stationClass) - rank(b.stationClass);
          return d !== 0 ? d : a.name.localeCompare(b.name);
        }),
    [game.stations]
  );

  const popularPairs = useMemo(() => getTravelinPopularPairs(game), [game]);

  const defaultPair = popularPairs[0] ?? {
    fromId: unlockedStations[0]?.id ?? 'GMR',
    toId: unlockedStations[1]?.id ?? 'BD',
  };

  const [originId, setOriginId] = useState<string>(defaultPair.fromId);
  const [destId, setDestId] = useState<string>(defaultPair.toId);
  const [classFilter, setClassFilter] = useState<TravelinClassFilter>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedClassKey, setSelectedClassKey] = useState<TravelinClassKey>('economy');

  const stationOptions = useMemo(
    () =>
      unlockedStations.map((st) => ({
        value: st.id,
        label: `${st.name} (${st.code})`,
        keywords: `${st.code} ${st.daop}`,
      })),
    [unlockedStations]
  );

  const results = useMemo(
    () => searchTravelinTickets(game, originId, destId, classFilter),
    [game, originId, destId, classFilter]
  );

  const selectedTicket: TravelinTicketResult | null = useMemo(
    () => (selectedTicketId ? results.find((r) => r.id === selectedTicketId) ?? null : null),
    [results, selectedTicketId]
  );

  const clock = formatSimClock(game.simTimeSec);
  const origSt = game.stations[originId];
  const destSt = game.stations[destId];

  const handleSwap = () => {
    sfx.click();
    setOriginId(destId);
    setDestId(originId);
    setSelectedTicketId(null);
  };

  const handleOpenTicket = (ticket: TravelinTicketResult) => {
    sfx.click();
    setSelectedTicketId(ticket.id);
    const preferred =
      classFilter !== 'all'
        ? ticket.fareOptions.find((f) => f.classKey === classFilter)
        : ticket.fareOptions[0];
    setSelectedClassKey(preferred?.classKey ?? 'economy');
  };

  return (
    <div className="phone-subapp travelin-app">
      {/* KAI Access Ocean Blue Top Header */}
      <div className="travelin-header">
        <button
          type="button"
          className="travelin-hdr-btn"
          aria-label={selectedTicket ? 'Kembali ke daftar tiket' : 'Kembali ke Menu Utama HP'}
          onClick={() => {
            sfx.click();
            if (selectedTicket) {
              setSelectedTicketId(null);
            } else {
              onBack();
            }
          }}
        >
          <ChevronLeft size={16} />
        </button>

        <div className="travelin-brand">
          <Ticket size={14} color="#ffd08a" />
          <strong>Travelin!</strong>
          <span className="travelin-kai-tag">RAIL</span>
        </div>

        <button
          type="button"
          className="travelin-hdr-btn"
          aria-label="Geser ponsel ke samping"
          title="Geser ke samping"
          onClick={onMinimize}
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      {/* Screen 2: KAI Boarding Pass & Ticket Detail */}
      {selectedTicket ? (
        <div className="travelin-scroll travelin-detail-wrap">
          <div className="travelin-bp-card">
            <div className="travelin-bp-strip">
              <span>BOARDING PASS</span>
              <span className="mono">{selectedTicket.trainNumberLabel}</span>
            </div>

            <div className="travelin-bp-body">
              <div className="travelin-bp-endpoints">
                <div className="travelin-bp-col">
                  <span className="travelin-bp-city">{selectedTicket.originName}</span>
                  <strong className="travelin-bp-code mono">{selectedTicket.originCode}</strong>
                  <span className="travelin-bp-time mono">{selectedTicket.departureHHMM}</span>
                </div>

                <div className="travelin-bp-mid">
                  <ArrowRight size={16} color="var(--kai-orange)" />
                  <span className="travelin-bp-dur mono">{selectedTicket.durationLabel}</span>
                  <small className="mono">{selectedTicket.distanceKm} km</small>
                </div>

                <div className="travelin-bp-col right">
                  <span className="travelin-bp-city">{selectedTicket.destName}</span>
                  <strong className="travelin-bp-code mono">{selectedTicket.destCode}</strong>
                  <span className="travelin-bp-time mono">{selectedTicket.arrivalHHMM}</span>
                </div>
              </div>

              <div className="travelin-bp-meta-grid">
                <div>
                  <span className="travelin-bp-label">KERETA API</span>
                  <strong>{selectedTicket.routeName}</strong>
                </div>
                <div>
                  <span className="travelin-bp-label">OPERATOR</span>
                  <strong>{game.company.name}</strong>
                </div>
                <div>
                  <span className="travelin-bp-label">LINTAS RELASI</span>
                  <strong className="mono">
                    {selectedTicket.routeOriginCode} ↔ {selectedTicket.routeDestCode}
                  </strong>
                </div>
                <div>
                  <span className="travelin-bp-label">KODE BOOKING</span>
                  <strong className="mono" style={{ color: 'var(--kai-orange)' }}>
                    {selectedTicket.bookingCode}
                  </strong>
                </div>
              </div>

              {/* Interactive Fare Comparison per Class */}
              <div className="travelin-class-picker">
                <div className="travelin-section-lbl">Pilih Kelas &amp; Harga Tiket</div>
                <div className="travelin-fare-cards">
                  {selectedTicket.fareOptions.map((opt) => {
                    const active = selectedClassKey === opt.classKey;
                    return (
                      <button
                        key={opt.classKey}
                        type="button"
                        className={`travelin-fare-opt ${active ? 'active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          setSelectedClassKey(opt.classKey);
                        }}
                      >
                        <div className="travelin-fare-opt-left">
                          <strong>{opt.classLabel}</strong>
                          <small className="mono">
                            {opt.seatsTotal > 0 ? `${opt.seatsTotal} kursi` : 'Tarif relasi'}
                          </small>
                        </div>
                        <span className="mono travelin-fare-opt-price">
                          {formatRupiahExact(opt.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stopping Stations Timeline */}
              <div className="travelin-stops-box">
                <div className="travelin-section-lbl">
                  <MapPin size={10} /> Pemberhentian ({selectedTicket.stopStations.length} stasiun)
                </div>
                <div className="travelin-stops-chips">
                  {selectedTicket.stopStations.map((st, idx) => (
                    <span
                      key={st.id}
                      className={`travelin-stop-chip ${
                        idx === 0 || idx === selectedTicket.stopStations.length - 1 ? 'end' : ''
                      }`}
                    >
                      <strong className="mono">{st.code}</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="travelin-perforation" aria-hidden="true" />

              {/* Stylized E-Boarding Barcode Strip */}
              <div className="travelin-barcode-row">
                <div className="travelin-barcode-bars" aria-hidden="true">
                  {Array.from({ length: 24 }).map((_, i) => (
                    <span
                      key={i}
                      style={{ width: i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1 }}
                    />
                  ))}
                </div>
                <span className="mono travelin-barcode-code">
                  {selectedTicket.bookingCode} · H{clock.day}
                </span>
              </div>

              <div className="travelin-detail-actions">
                {selectedTicket.assignedTrainId && (
                  <button
                    type="button"
                    className="travelin-cta-btn primary"
                    onClick={() => {
                      sfx.horn();
                      setSelectedTrainId(selectedTicket.assignedTrainId!);
                      setFollowTrainId(selectedTicket.assignedTrainId!);
                    }}
                  >
                    <Eye size={12} /> Pantau KA
                  </button>
                )}
                <button
                  type="button"
                  className="travelin-cta-btn secondary"
                  onClick={() => openRoutePanelTab('routes')}
                >
                  <Settings2 size={12} /> Atur Tarif
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Screen 1: KAI Access Ticket Search & Results */
        <div className="travelin-scroll">
          {/* Blue Curved Hero Backdrop + Floating Booking Card */}
          <div className="travelin-hero-bg">
            <div className="travelin-hero-sub">
              <span>Pesan &amp; Cek Tiket KA Antarkota</span>
              <span className="mono">H{clock.day} · {clock.hhmm}</span>
            </div>
          </div>

          <div className="travelin-booking-card">
            <div className="travelin-od-fields">
              <div className="travelin-field-group">
                <label className="travelin-field-lbl">Asal</label>
                <SearchableSelect
                  value={originId}
                  options={stationOptions}
                  placeholder="Pilih stasiun asal"
                  searchPlaceholder="Cari stasiun asal..."
                  onChange={(val) => {
                    setOriginId(val);
                    setSelectedTicketId(null);
                  }}
                />
              </div>

              <button
                type="button"
                className="travelin-swap-btn"
                aria-label="Tukar stasiun asal dan tujuan"
                title="Tukar asal & tujuan"
                onClick={handleSwap}
              >
                <ArrowDownUp size={13} />
              </button>

              <div className="travelin-field-group">
                <label className="travelin-field-lbl">Tujuan</label>
                <SearchableSelect
                  value={destId}
                  options={stationOptions}
                  placeholder="Pilih stasiun tujuan"
                  searchPlaceholder="Cari stasiun tujuan..."
                  onChange={(val) => {
                    setDestId(val);
                    setSelectedTicketId(null);
                  }}
                />
              </div>
            </div>

            {/* Class Filter Pills */}
            <div className="travelin-class-pills" role="tablist" aria-label="Filter kelas kereta">
              {CLASS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={classFilter === f.id}
                  className={`travelin-pill ${classFilter === f.id ? 'active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setClassFilter(f.id);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick-Pick Popular Routes */}
          {popularPairs.length > 0 && (
            <div className="travelin-quick-row">
              {popularPairs.map((pair) => {
                const isSelected = pair.fromId === originId && pair.toId === destId;
                return (
                  <button
                    key={`${pair.fromId}_${pair.toId}`}
                    type="button"
                    className={`travelin-quick-chip mono ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      sfx.click();
                      setOriginId(pair.fromId);
                      setDestId(pair.toId);
                      setSelectedTicketId(null);
                    }}
                  >
                    {pair.fromCode}→{pair.toCode}
                  </button>
                );
              })}
            </div>
          )}

          {/* Search Results List */}
          <div className="travelin-results-wrap">
            <div className="travelin-results-head">
              <strong>
                {origSt?.code ?? originId} → {destSt?.code ?? destId}
              </strong>
              <span className="mono">{results.length} jadwal</span>
            </div>

            {originId === destId ? (
              <div className="travelin-empty">
                <TrainFront size={18} color="var(--cobalt)" />
                <span>Pilih stasiun asal dan tujuan yang berbeda.</span>
              </div>
            ) : results.length === 0 ? (
              <div className="travelin-empty">
                <TrainFront size={18} color="var(--cobalt)" />
                <strong>Belum ada relasi melayani rute ini</strong>
                <small>
                  Buat relasi {origSt?.code ?? originId} ↔ {destSt?.code ?? destId} untuk menjual
                  tiket di Travelin!
                </small>
                <button
                  type="button"
                  className="travelin-cta-btn orange"
                  onClick={() => openRouteBuilderFromStation(originId)}
                >
                  <Plus size={12} /> Buat Relasi Ini
                </button>
              </div>
            ) : (
              <div className="travelin-ticket-list">
                {results.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    className="travelin-ticket-card"
                    onClick={() => handleOpenTicket(ticket)}
                  >
                    <div className="travelin-tc-top">
                      <div className="travelin-tc-title">
                        <span
                          className="travelin-tc-dot"
                          style={{ background: ticket.routeColor }}
                        />
                        <span className="mono travelin-tc-ka">{ticket.trainNumberLabel}</span>
                        <strong className="travelin-tc-name">{ticket.routeName}</strong>
                      </div>
                      <span className={`travelin-tc-status tone-${ticket.status}`}>
                        {ticket.status === 'available'
                          ? 'TERSEDIA'
                          : ticket.status === 'no_train'
                            ? 'BELUM ADA KA'
                            : 'NONAKTIF'}
                      </span>
                    </div>

                    <div className="travelin-tc-timeline">
                      <div className="travelin-tc-end">
                        <strong className="mono">{ticket.departureHHMM}</strong>
                        <span className="mono">{ticket.originCode}</span>
                      </div>
                      <div className="travelin-tc-line">
                        <span className="mono travelin-tc-dur">
                          <Clock size={9} /> {ticket.durationLabel}
                        </span>
                        <div className="travelin-tc-bar" />
                        <small className="mono">{ticket.distanceKm} km</small>
                      </div>
                      <div className="travelin-tc-end right">
                        <strong className="mono">{ticket.arrivalHHMM}</strong>
                        <span className="mono">{ticket.destCode}</span>
                      </div>
                    </div>

                    <div className="travelin-perforation slim" aria-hidden="true" />

                    <div className="travelin-tc-foot">
                      <div className="travelin-tc-classes">
                        {ticket.fareOptions.map((f) => (
                          <span key={f.classKey} className="travelin-cls-badge mono">
                            {f.shortCode}
                          </span>
                        ))}
                        {ticket.hasDining && (
                          <span className="travelin-cls-badge dining" title="Kereta Makan">
                            <Utensils size={8} /> M1
                          </span>
                        )}
                        {ticket.pricePosition === 'kompetitif' && (
                          <span
                            className="travelin-cls-badge"
                            style={{ background: 'var(--emerald-soft)', color: 'var(--emerald)' }}
                            title="Lebih hemat dibanding relasi pesaing pada rute ini"
                          >
                            Hemat
                          </span>
                        )}
                        {ticket.pricePosition === 'premium' && (
                          <span
                            className="travelin-cls-badge"
                            style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}
                            title="Tarif premium dibanding relasi lain pada rute ini"
                          >
                            Premium
                          </span>
                        )}
                      </div>
                      <div className="travelin-tc-price">
                        <small>Mulai</small>
                        <strong className="mono">{formatRupiahExact(ticket.lowestPrice)}</strong>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
