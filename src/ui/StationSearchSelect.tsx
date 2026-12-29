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
    <div className="u-relative" ref={wrapperRef}>
      <button
        type="button"
        className="game-select u-row u-between u-gap-6 u-text-left u-pointer"
        aria-expanded={open}
        aria-label={ariaLabel && `${ariaLabel}: ${selectedStation?.name ?? emptyOptionLabel ?? placeholder}`}
        style={{ paddingRight: 8 }}
        onClick={() => {
          sfx.click();
          setOpen((prev) => !prev);
        }}
      >
        <span className="u-truncate u-flex-1 u-min-w-0">
          {selectedStation ? (
            <>
              <strong>{selectedStation.name}</strong>{' '}
              <span className="mono u-fs-10 u-c-cobalt">
                ({selectedStation.code})
              </span>{' '}
              <span className="u-fs-10 u-c-muted">
                • {getStationCityName(selectedStation)}
              </span>
            </>
          ) : (
            <span className="u-c-muted">{emptyOptionLabel ?? placeholder}</span>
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
            className="u-row u-gap-6 u-p-6-8 u-bg-paper"
            style={{ borderBottom: '1px solid var(--rule-soft)' }}
          >
            <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
            <input
              className="u-border-none u-bg-none u-fs-11-5 u-fw-600 u-w-full u-c-ink"
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari stasiun, kota, atau kode..."
              style={{ outline: 'none' }}
            />
            {query && (
              <button
                className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
                type="button"
                onClick={() => setQuery('')}
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="u-scroll-y u-flex-1">
            {emptyOptionLabel && !query.trim() && (
              <button
                className="u-w-full u-text-left u-p-7-9 u-pointer u-fs-11 u-fw-700 u-c-cobalt"
                type="button"
                style={{ border: 'none', borderBottom: '1px solid var(--rule-soft)', background: value === '' ? 'var(--cobalt-soft)' : '#ffffff' }}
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
              <div className="u-fs-11 u-c-muted u-text-center" style={{ padding: '12px 10px' }}>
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
                    className="u-row u-w-full u-text-left u-p-6-9 u-pointer u-between u-gap-6"
                    key={st.id}
                    type="button"
                    style={{ border: 'none', borderBottom: '1px solid var(--rule-soft)', background: isSelected ? 'var(--cobalt-soft)' : '#ffffff' }}
                    onClick={() => {
                      sfx.click();
                      onChange(st.id);
                      setOpen(false);
                    }}
                  >
                    <div className="u-min-w-0 u-flex-1">
                      <div className="u-row u-gap-5 u-wrap">
                        <span className="u-fs-11-5 u-c-ink" style={{ fontWeight: tier < 2 ? 800 : 700 }}>
                          {st.name}
                        </span>
                        <span className="mono u-fs-9-5 u-fw-800 u-c-cobalt">
                          ({st.code})
                        </span>
                        <span className="u-iflex u-items-center u-gap-2 u-fs-9-5 u-fw-700 u-c-muted"
                        >
                          <MapPin size={9} /> {city}
                        </span>
                      </div>
                    </div>
                    <span
                      className="badge-tag u-fs-7-5 u-p-1-4 u-shrink-0"
                      style={{ background: badgeBg, color: badgeColor, border: `1px solid ${badgeColor}` }}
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
