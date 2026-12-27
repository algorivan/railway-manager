import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import type { Station } from '../sim/types';

/** Real Indonesian City / Kabupaten label for every active Java railway station (DAOP 1–9) */
const STATION_CITY_MAP: Record<string, string> = {
  // DAOP 1 — Jakarta, Banten, Bekasi, Karawang
  GMR: 'Jakarta',
  JAKK: 'Jakarta',
  PSE: 'Jakarta',
  JNG: 'Jakarta',
  THB: 'Jakarta',
  MRI: 'Jakarta',
  CUK: 'Jakarta',
  SRP: 'Tangerang Selatan',
  PRP: 'Kab. Bogor',
  TGS: 'Kab. Tangerang',
  MJ: 'Lebak',
  RK: 'Lebak',
  CTN: 'Serang',
  SG: 'Serang',
  CLG: 'Cilegon',
  KRC: 'Cilegon',
  MER: 'Cilegon',
  BKS: 'Bekasi',
  TB: 'Bekasi',
  CIT: 'Bekasi',
  CKR: 'Bekasi',
  LMB: 'Bekasi',
  KDH: 'Karawang',
  KRW: 'Karawang',
  KLI: 'Karawang',
  KOS: 'Karawang',
  DWN: 'Karawang',
  CKP: 'Karawang',
  // DAOP 2 — Purwakarta, Bandung, Garut, Tasikmalaya, Ciamis, Banjar
  CBR: 'Purwakarta',
  PWK: 'Purwakarta',
  CA: 'Purwakarta',
  SUT: 'Purwakarta',
  PLR: 'Purwakarta',
  RH: 'Bandung Barat',
  SKT: 'Bandung Barat',
  CLE: 'Bandung Barat',
  PDL: 'Bandung Barat',
  GK: 'Bandung Barat',
  CMI: 'Cimahi',
  CMD: 'Cimahi',
  BD: 'Bandung',
  KAC: 'Bandung',
  GDB: 'Bandung',
  CMK: 'Bandung',
  RCK: 'Kab. Bandung',
  HRP: 'Kab. Bandung',
  CCL: 'Kab. Bandung',
  NG: 'Kab. Bandung',
  LL: 'Garut',
  KRP: 'Garut',
  CB: 'Garut',
  WNR: 'Garut',
  BM: 'Garut',
  CPD: 'Garut',
  GRT: 'Garut',
  CAW: 'Tasikmalaya',
  RHJ: 'Tasikmalaya',
  TSM: 'Tasikmalaya',
  AW: 'Tasikmalaya',
  MNJ: 'Tasikmalaya',
  CI: 'Ciamis',
  BJG: 'Ciamis',
  BJR: 'Banjar',
  LN: 'Banjar',
  // DAOP 3 — Subang, Indramayu, Cirebon, Brebes
  TJS: 'Subang',
  PAB: 'Subang',
  PGB: 'Subang',
  CRA: 'Subang',
  HGL: 'Indramayu',
  CLH: 'Indramayu',
  TIS: 'Indramayu',
  TLS: 'Indramayu',
  JTB: 'Indramayu',
  KTM: 'Indramayu',
  AWN: 'Cirebon',
  BDW: 'Cirebon',
  CN: 'Cirebon',
  CNP: 'Cirebon',
  WDW: 'Cirebon',
  BBK: 'Cirebon',
  LWG: 'Cirebon',
  SDU: 'Cirebon',
  CLD: 'Cirebon',
  LOS: 'Brebes',
  TGN: 'Brebes',
  BKA: 'Brebes',
  BB: 'Brebes',
  KGG: 'Brebes',
  SGG: 'Brebes',
  // DAOP 4 — Tegal, Pemalang, Pekalongan, Batang, Kendal, Semarang, Demak, Grobogan, Blora
  TG: 'Tegal',
  LR: 'Tegal',
  SD: 'Tegal',
  PPK: 'Tegal',
  PML: 'Pemalang',
  PTA: 'Pemalang',
  CO: 'Pemalang',
  SRI: 'Pekalongan',
  PK: 'Pekalongan',
  BTG: 'Batang',
  UJN: 'Batang',
  KRM: 'Batang',
  PLB: 'Batang',
  KRN: 'Batang',
  WLR: 'Kendal',
  KBD: 'Kendal',
  KLN: 'Kendal',
  MKG: 'Semarang',
  SMC: 'Semarang',
  SMT: 'Semarang',
  ATA: 'Semarang',
  DMK: 'Demak',
  BBG: 'Demak',
  GUB: 'Grobogan',
  KGT: 'Grobogan',
  SBO: 'Grobogan',
  NBO: 'Grobogan',
  JBN: 'Grobogan',
  KDN: 'Grobogan',
  TGG: 'Grobogan',
  KEJ: 'Grobogan',
  GD: 'Grobogan',
  TW: 'Boyolali',
  DPL: 'Blora',
  RBG: 'Blora',
  WDU: 'Blora',
  CU: 'Blora',
  // DAOP 5 — Brebes Selatan, Banyumas, Cilacap, Kebumen, Purworejo
  LGK: 'Brebes',
  BMA: 'Brebes',
  KRT: 'Brebes',
  PTG: 'Brebes',
  KRR: 'Banyumas',
  KGD: 'Banyumas',
  PWT: 'Purwokerto',
  NTG: 'Banyumas',
  KBS: 'Banyumas',
  RDN: 'Banyumas',
  KMN: 'Banyumas',
  SPH: 'Banyumas',
  TBK: 'Banyumas',
  MLW: 'Cilacap',
  CP: 'Cilacap',
  SDR: 'Cilacap',
  GDM: 'Cilacap',
  KWG: 'Cilacap',
  JRL: 'Cilacap',
  MA: 'Cilacap',
  KYA: 'Cilacap',
  IJ: 'Kebumen',
  GB: 'Kebumen',
  KA: 'Kebumen',
  SRW: 'Kebumen',
  KM: 'Kebumen',
  KWN: 'Kebumen',
  PBG: 'Kebumen',
  BTO: 'Purworejo',
  KTA: 'Purworejo',
  JN: 'Purworejo',
  WJ: 'Purworejo',
  // DAOP 6 — DIY, Klaten, Solo, Sragen
  WT: 'Kulon Progo',
  STL: 'Kulon Progo',
  RWL: 'Sleman',
  PTN: 'Sleman',
  MGW: 'Sleman',
  BBN: 'Sleman',
  YK: 'Yogyakarta',
  LPN: 'Yogyakarta',
  SWT: 'Klaten',
  KT: 'Klaten',
  CE: 'Klaten',
  DL: 'Klaten',
  GW: 'Sukoharjo',
  PWS: 'Solo',
  SLO: 'Solo',
  SK: 'Solo',
  PL: 'Karanganyar',
  KMR: 'Karanganyar',
  SMB: 'Sragen',
  KDO: 'Sragen',
  MSR: 'Sragen',
  SR: 'Sragen',
  KDB: 'Sragen',
  // DAOP 7 — Ngawi, Magetan, Madiun, Nganjuk, Jombang, Kediri, Tulungagung, Blitar
  WK: 'Ngawi',
  KDU: 'Ngawi',
  PA: 'Ngawi',
  GG: 'Ngawi',
  BGT: 'Magetan',
  MN: 'Madiun',
  BBD: 'Madiun',
  CRB: 'Madiun',
  SRD: 'Madiun',
  BGR: 'Nganjuk',
  NJ: 'Nganjuk',
  SKM: 'Nganjuk',
  BRN: 'Nganjuk',
  KTS: 'Nganjuk',
  SMG: 'Jombang',
  JG: 'Jombang',
  PTR: 'Jombang',
  SUM: 'Jombang',
  CRM: 'Jombang',
  PWA: 'Kediri',
  PPR: 'Kediri',
  MNG: 'Kediri',
  KD: 'Kediri',
  NDL: 'Kediri',
  KRS: 'Kediri',
  NJG: 'Tulungagung',
  TA: 'Tulungagung',
  SBL: 'Tulungagung',
  NT: 'Tulungagung',
  RJ: 'Tulungagung',
  BL: 'Blitar',
  GRM: 'Blitar',
  TLN: 'Blitar',
  WG: 'Blitar',
  KSB: 'Blitar',
  // DAOP 8 — Bojonegoro, Lamongan, Gresik, Surabaya, Mojokerto, Sidoarjo, Pasuruan, Malang
  TBO: 'Bojonegoro',
  KTT: 'Bojonegoro',
  BJ: 'Bojonegoro',
  KPS: 'Bojonegoro',
  SRO: 'Bojonegoro',
  BWO: 'Bojonegoro',
  BBT: 'Lamongan',
  PCG: 'Lamongan',
  LMG: 'Lamongan',
  DD: 'Gresik',
  CME: 'Gresik',
  BNW: 'Surabaya',
  KDA: 'Surabaya',
  SBI: 'Surabaya',
  SGU: 'Surabaya',
  WO: 'Surabaya',
  MR: 'Mojokerto',
  TRK: 'Sidoarjo',
  KRI: 'Sidoarjo',
  BH: 'Sidoarjo',
  SPJ: 'Sidoarjo',
  WR: 'Sidoarjo',
  GDG: 'Sidoarjo',
  SDA: 'Sidoarjo',
  TGA: 'Sidoarjo',
  PR: 'Sidoarjo',
  BG: 'Pasuruan',
  SKJ: 'Pasuruan',
  SN: 'Pasuruan',
  PS: 'Pasuruan',
  GI: 'Pasuruan',
  PGJ: 'Kab. Malang',
  SBP: 'Kab. Malang',
  NBK: 'Kab. Malang',
  KPN: 'Kab. Malang',
  PSJ: 'Kab. Malang',
  LW: 'Kab. Malang',
  SGS: 'Kab. Malang',
  BMG: 'Malang',
  MLK: 'Malang',
  ML: 'Malang',
  // DAOP 9 — Probolinggo, Lumajang, Jember, Banyuwangi
  BYS: 'Probolinggo',
  PB: 'Probolinggo',
  LEC: 'Probolinggo',
  MLG: 'Probolinggo',
  KK: 'Lumajang',
  RN: 'Lumajang',
  JTR: 'Lumajang',
  TGL: 'Jember',
  BGS: 'Jember',
  RBP: 'Jember',
  JR: 'Jember',
  AJ: 'Jember',
  KOT: 'Jember',
  KLT: 'Jember',
  LD: 'Jember',
  SMR: 'Jember',
  GRH: 'Jember',
  MRW: 'Jember',
  KBR: 'Banyuwangi',
  GLM: 'Banyuwangi',
  SWD: 'Banyuwangi',
  KSL: 'Banyuwangi',
  TGR: 'Banyuwangi',
  SGL: 'Banyuwangi',
  RGP: 'Banyuwangi',
  BWK: 'Banyuwangi',
  AG: 'Banyuwangi',
  BWI: 'Banyuwangi',
};

export function getStationCityName(station: Station): string {
  return STATION_CITY_MAP[station.id] ?? station.daop.replace(/\s+[IVX]+$/, '');
}

function getCityTierRank(st: Station): number {
  if (st.stationClass === 'besar' || st.isMajorHub) return 0;
  if (st.stationClass === 'menengah') return 1;
  return 2;
}

interface StationSearchSelectProps {
  stations: Station[];
  value: string;
  onChange: (stationId: string) => void;
  placeholder?: string;
  emptyOptionLabel?: string;
  inlineOptions?: boolean;
  ariaLabel?: string;
}

/**
 * Searchable Dropdown Selector for Railway Stations:
 * - Shows City/Kabupaten badge right beside every station name
 * - Prioritizes Major & Medium City stations at the top of search results
 * - Searches across station name, station code, and city name simultaneously
 */
export function StationSearchSelect({
  stations,
  value,
  onChange,
  placeholder = 'Pilih stasiun...',
  emptyOptionLabel,
  inlineOptions = false,
  ariaLabel,
}: StationSearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectableStations = useMemo(
    () => stations.filter((s) => !s.isJunctionNode),
    [stations]
  );

  const selectedStation = useMemo(
    () => selectableStations.find((s) => s.id === value) ?? null,
    [selectableStations, value]
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const filteredStations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = selectableStations
      .map((st) => {
        const city = getStationCityName(st);
        const tier = getCityTierRank(st);
        if (!q) {
          return { st, city, tier, matchScore: 0 };
        }
        const nameL = st.name.toLowerCase();
        const codeL = st.code.toLowerCase();
        const cityL = city.toLowerCase();
        const matched = nameL.includes(q) || codeL.includes(q) || cityL.includes(q);
        if (!matched) return null;

        // Higher relevance for exact code / startsWith match while preserving city-first top results
        let matchScore = 2;
        if (codeL === q || nameL === q || cityL === q) matchScore = 0;
        else if (codeL.startsWith(q) || nameL.startsWith(q) || cityL.startsWith(q)) matchScore = 1;
        return { st, city, tier, matchScore };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Always prioritize City Stations (besar -> menengah) at the top of the list!
    list.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.matchScore !== b.matchScore) return a.matchScore - b.matchScore;
      if (b.st.dailyDemand !== a.st.dailyDemand) return b.st.dailyDemand - a.st.dailyDemand;
      return a.st.name.localeCompare(b.st.name);
    });
    return list;
  }, [selectableStations, query]);

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="game-select"
        aria-expanded={open}
        aria-label={ariaLabel && `${ariaLabel}: ${selectedStation?.name ?? emptyOptionLabel ?? placeholder}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          textAlign: 'left',
          cursor: 'pointer',
          paddingRight: 8,
        }}
        onClick={() => {
          sfx.click();
          setOpen((prev) => !prev);
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0 }}>
          {selectedStation ? (
            <>
              <strong>{selectedStation.name}</strong>{' '}
              <span className="mono" style={{ fontSize: 10, color: 'var(--cobalt)' }}>
                ({selectedStation.code})
              </span>{' '}
              <span style={{ fontSize: 10, color: 'var(--muted)' }}>
                • {getStationCityName(selectedStation)}
              </span>
            </>
          ) : (
            <span style={{ color: 'var(--muted)' }}>{emptyOptionLabel ?? placeholder}</span>
          )}
        </span>
        <ChevronDown size={13} color="var(--muted)" style={{ flexShrink: 0 }} />
      </button>

      {open && (
        <div
          style={{
            ...(inlineOptions
              ? { marginTop: 5 }
              : { position: 'absolute', top: 'calc(100% + 5px)', left: 0, right: 0, zIndex: 60 }),
            background: '#ffffff',
            border: '1px solid var(--rule)',
            borderRadius: 12,
            overflow: 'hidden',
            boxShadow: inlineOptions ? undefined : 'var(--shadow-float)',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: 260,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 8px',
              borderBottom: '1px solid var(--rule-soft)',
              background: 'var(--paper)',
            }}
          >
            <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari stasiun, kota, atau kode..."
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 11.5,
                fontWeight: 600,
                width: '100%',
                color: 'var(--ink)',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 2,
                  color: 'var(--muted)',
                }}
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {emptyOptionLabel && !query.trim() && (
              <button
                type="button"
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '7px 9px',
                  border: 'none',
                  borderBottom: '1px solid var(--rule-soft)',
                  background: value === '' ? 'var(--cobalt-soft)' : '#ffffff',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--cobalt)',
                }}
                onClick={() => {
                  sfx.click();
                  onChange('');
                  setOpen(false);
                }}
              >
                {emptyOptionLabel}
              </button>
            )}

            {filteredStations.length === 0 ? (
              <div style={{ padding: '12px 10px', fontSize: 11, color: 'var(--muted)', textAlign: 'center' }}>
                Tidak ditemukan
              </div>
            ) : (
              filteredStations.map(({ st, city, tier }) => {
                const isSelected = st.id === value;
                const badgeBg =
                  tier === 0
                    ? 'var(--vermilion-soft)'
                    : tier === 1
                      ? 'var(--cobalt-soft)'
                      : 'var(--paper)';
                const badgeColor =
                  tier === 0 ? 'var(--vermilion)' : tier === 1 ? 'var(--cobalt)' : 'var(--muted)';
                const badgeText = tier === 0 ? 'KOTA UTAMA' : tier === 1 ? 'KOTA' : 'LOKAL';

                return (
                  <button
                    key={st.id}
                    type="button"
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '6px 9px',
                      border: 'none',
                      borderBottom: '1px solid var(--rule-soft)',
                      background: isSelected ? 'var(--cobalt-soft)' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                    }}
                    onClick={() => {
                      sfx.click();
                      onChange(st.id);
                      setOpen(false);
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, fontWeight: tier < 2 ? 800 : 700, color: 'var(--ink)' }}>
                          {st.name}
                        </span>
                        <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--cobalt)' }}>
                          ({st.code})
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2,
                            fontSize: 9.5,
                            fontWeight: 700,
                            color: 'var(--muted)',
                          }}
                        >
                          <MapPin size={9} /> {city}
                        </span>
                      </div>
                    </div>
                    <span
                      className="badge-tag"
                      style={{
                        background: badgeBg,
                        color: badgeColor,
                        border: `1px solid ${badgeColor}`,
                        fontSize: 7.5,
                        padding: '1px 4px',
                        flexShrink: 0,
                      }}
                    >
                      {badgeText}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
