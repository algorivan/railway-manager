import { ensureGovCoopState, resolveGovContractGeometry } from './govContracts';
import { isExpansionUnlocked } from './researchTree';
import type {
  GameState,
  GovCoopContract,
  GovCoopState,
  GovMouLetter,
  GovPartnerAgency,
} from './types';

/** Jumlah surat MoU yang boleh menunggu tanda tangan pada saat bersamaan */
export const GOV_MOU_MAX_OPEN_LETTERS = 2;
/** Jeda sebelum instansi mengirim surat baru untuk MoU yang hangus */
export const GOV_MOU_REISSUE_COOLDOWN_DAYS = 5;

export interface GovMouOfferRule {
  minTrips: number;
  minOtpPercent: number;
  /** Skala reputasi 0–100 (20 poin = 1 bintang) */
  minReputation: number;
  /** Lama surat berlaku sejak hari terbit */
  validDays: number;
}

export const GOV_MOU_OFFER_RULES: Readonly<Record<string, GovMouOfferRule>> = {
  // Perintis daerah: terbit paling awal
  GOV_JABAR_PRIANGAN: { minTrips: 4, minOtpPercent: 75, minReputation: 50, validDays: 6 },
  GOV_BANTEN_MERAK: { minTrips: 4, minOtpPercent: 75, minReputation: 50, validDays: 6 },
  GOV_CILACAP_PORT: { minTrips: 6, minOtpPercent: 75, minReputation: 50, validDays: 6 },
  GOV_JABAR_GARUT: { minTrips: 6, minOtpPercent: 78, minReputation: 55, validDays: 5 },
  GOV_JABAR_PANGRANGO: { minTrips: 6, minOtpPercent: 78, minReputation: 55, validDays: 5 },
  // Koridor antarkota
  GOV_KEMENHUB_CN: { minTrips: 8, minOtpPercent: 80, minReputation: 60, validDays: 5 },
  GOV_JATENG_DEMAK: { minTrips: 8, minOtpPercent: 78, minReputation: 60, validDays: 5 },
  GOV_JATIM_DHOHO: { minTrips: 8, minOtpPercent: 80, minReputation: 60, validDays: 5 },
  GOV_JATIM_TAPALKUDA: { minTrips: 8, minOtpPercent: 78, minReputation: 60, validDays: 5 },
  GOV_JATENG_PANTURA: { minTrips: 12, minOtpPercent: 80, minReputation: 60, validDays: 5 },
  // Penugasan bernilai tinggi: syarat lebih berat, waktu lebih sempit
  GOV_DIY_BUDAYA: { minTrips: 12, minOtpPercent: 82, minReputation: 64, validDays: 4 },
  GOV_BUMN_SOETTA: { minTrips: 20, minOtpPercent: 85, minReputation: 68, validDays: 4 },
  GOV_KRL_BOGOR: { minTrips: 20, minOtpPercent: 82, minReputation: 66, validDays: 4 },
  GOV_KRL_JOGLO: { minTrips: 20, minOtpPercent: 82, minReputation: 66, validDays: 4 },
};

const DEFAULT_OFFER_RULE: GovMouOfferRule = {
  minTrips: 8,
  minOtpPercent: 80,
  minReputation: 60,
  validDays: 5,
};

export interface GovAgencyLetterhead {
  /** Baris teratas kop: lembaga induk */
  institution: string;
  /** Baris kedua kop: unit penerbit surat */
  unit: string;
  city: string;
  /** Kode unit pada nomor surat */
  letterCode: string;
  signatoryTitle: string;
}

/**
 * Kop surat fiktif per instansi. Sengaja tanpa alamat, nama pejabat, maupun lambang resmi
 * supaya dokumen permainan tidak bisa disangka surat sungguhan.
 */
export const GOV_AGENCY_LETTERHEADS: Readonly<Record<GovPartnerAgency, GovAgencyLetterhead>> = {
  kemenhub: {
    institution: 'Kementerian Perhubungan',
    unit: 'Direktorat Jenderal Perkeretaapian',
    city: 'Jakarta',
    letterCode: 'DJKA',
    signatoryTitle: 'Direktur Jenderal Perkeretaapian',
  },
  kemenparekraf: {
    institution: 'Kementerian Pariwisata dan Ekonomi Kreatif',
    unit: 'Deputi Pengembangan Destinasi Wisata',
    city: 'Jakarta',
    letterCode: 'PAREKRAF',
    signatoryTitle: 'Deputi Pengembangan Destinasi',
  },
  kemenbumn: {
    institution: 'Kementerian Badan Usaha Milik Negara',
    unit: 'Deputi Infrastruktur dan Logistik',
    city: 'Jakarta',
    letterCode: 'BUMN',
    signatoryTitle: 'Deputi Infrastruktur dan Logistik',
  },
  pemprov_jabar: {
    institution: 'Pemerintah Provinsi Jawa Barat',
    unit: 'Dinas Perhubungan',
    city: 'Bandung',
    letterCode: 'DISHUB-JABAR',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
  pemprov_jateng: {
    institution: 'Pemerintah Provinsi Jawa Tengah',
    unit: 'Dinas Perhubungan',
    city: 'Semarang',
    letterCode: 'DISHUB-JATENG',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
  pemda_diy: {
    institution: 'Pemerintah Daerah Daerah Istimewa Yogyakarta',
    unit: 'Dinas Perhubungan',
    city: 'Yogyakarta',
    letterCode: 'DISHUB-DIY',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
  pemprov_jatim: {
    institution: 'Pemerintah Provinsi Jawa Timur',
    unit: 'Dinas Perhubungan',
    city: 'Surabaya',
    letterCode: 'DISHUB-JATIM',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
  pemprov_banten: {
    institution: 'Pemerintah Provinsi Banten',
    unit: 'Dinas Perhubungan',
    city: 'Serang',
    letterCode: 'DISHUB-BANTEN',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
  pemkab_banyuwangi: {
    institution: 'Pemerintah Kabupaten Banyuwangi',
    unit: 'Dinas Perhubungan',
    city: 'Banyuwangi',
    letterCode: 'DISHUB-BWI',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
  pemkab_cilacap: {
    institution: 'Pemerintah Kabupaten Cilacap',
    unit: 'Dinas Perhubungan',
    city: 'Cilacap',
    letterCode: 'DISHUB-CLP',
    signatoryTitle: 'Kepala Dinas Perhubungan',
  },
};

type BundleLookup = Parameters<typeof resolveGovContractGeometry>[2];

export function getGovMouOfferRule(contractId: string): GovMouOfferRule {
  return GOV_MOU_OFFER_RULES[contractId] ?? DEFAULT_OFFER_RULE;
}

export function getGovMouDaysLeft(letter: GovMouLetter, currentDay: number): number {
  return Math.max(0, letter.expiresAtDay - currentDay);
}

/** Surat yang masih menunggu tanda tangan, paling mendesak lebih dulu */
export function getOpenGovMouLetters(state: Pick<GameState, 'govCoop' | 'simTimeSec'>): GovMouLetter[] {
  const day = Math.floor(state.simTimeSec / 86_400) + 1;
  return Object.values(state.govCoop?.letters ?? {})
    .filter((letter) => letter.status === 'open' && day <= letter.expiresAtDay)
    .sort((a, b) => a.expiresAtDay - b.expiresAtDay || a.letterNo.localeCompare(b.letterNo));
}

export interface GovMouConditionItem {
  id: 'tutorial' | 'network' | 'expansion' | 'trips' | 'otp' | 'reputation';
  label: string;
  met: boolean;
}

const stars = (reputation: number) => (reputation / 20).toFixed(1).replace('.', ',');

/** Syarat terbitnya surat penawaran sebuah MoU, siap tampil sebagai daftar periksa */
export function evaluateGovMouConditions(
  state: GameState,
  contract: GovCoopContract,
  getBundle: BundleLookup
): { items: GovMouConditionItem[]; allMet: boolean; isAlreadyOpen: boolean } {
  const rule = getGovMouOfferRule(contract.id);
  const geometry = resolveGovContractGeometry(state, contract, getBundle);
  const items: GovMouConditionItem[] = [];
  if (state.tutorialStep !== 'done') {
    items.push({ id: 'tutorial', label: 'Selesaikan tutorial', met: false });
  }
  items.push({
    id: 'network',
    label: `Jaringan sampai ke koridor ${contract.fromId}–${contract.toId}`,
    met: geometry.isConnected,
  });
  if (contract.requiredExpansion) {
    items.push({
      id: 'expansion',
      label: 'Riset ekspansi terkait selesai',
      met: isExpansionUnlocked(state, contract.requiredExpansion),
    });
  }
  items.push(
    {
      id: 'trips',
      label: `${Math.min(state.totalTripsCompleted, rule.minTrips)} dari ${rule.minTrips} trip tuntas`,
      met: state.totalTripsCompleted >= rule.minTrips,
    },
    {
      id: 'otp',
      label: `OTP minimal ${rule.minOtpPercent}%`,
      met: state.otpPercent >= rule.minOtpPercent,
    },
    {
      id: 'reputation',
      label: `Reputasi minimal ${stars(rule.minReputation)} bintang`,
      met: state.reputation >= rule.minReputation,
    }
  );
  return { items, allMet: items.every((item) => item.met), isAlreadyOpen: geometry.isAlreadyOpen };
}

function buildLetterNo(contract: GovCoopContract, companyCode: string, seq: number, day: number): string {
  const code = companyCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'KA';
  const unit = GOV_AGENCY_LETTERHEADS[contract.agency].letterCode;
  return `${String(seq).padStart(3, '0')}/MoU/${unit}/${code}/H-${String(day).padStart(3, '0')}`;
}

export interface GovMouSettlement {
  issued: GovMouLetter[];
  expired: GovMouLetter[];
  withdrawn: GovMouLetter[];
}

/**
 * Pergantian hari surat MoU: hanguskan yang lewat tenggat, tarik yang koridornya sudah dibuka
 * sendiri, lalu terbitkan paling banyak satu surat baru. Mengubah `gov` langsung karena
 * dipanggil dari dalam tick simulasi yang sudah menyalin state-nya.
 */
export function settleGovMouLetters(
  state: GameState,
  gov: GovCoopState,
  currentDay: number,
  getBundle: BundleLookup
): GovMouSettlement {
  const result: GovMouSettlement = { issued: [], expired: [], withdrawn: [] };
  if (gov.lettersPaused) return result;

  let openCount = 0;
  for (const letter of Object.values(gov.letters)) {
    if (letter.status !== 'open') continue;
    const contract = gov.contracts[letter.contractId];
    if (contract && resolveGovContractGeometry(state, contract, getBundle).isAlreadyOpen) {
      letter.status = 'withdrawn';
      letter.closedAtDay = currentDay;
      result.withdrawn.push({ ...letter });
    } else if (currentDay > letter.expiresAtDay) {
      letter.status = 'expired';
      letter.closedAtDay = currentDay;
      result.expired.push({ ...letter });
    } else {
      openCount += 1;
    }
  }

  if (openCount >= GOV_MOU_MAX_OPEN_LETTERS || currentDay < gov.breachCooldownUntilDay) return result;

  const candidates = Object.values(gov.contracts)
    .filter((contract) => {
      if (contract.status !== 'available') return false;
      const last = gov.letters[contract.id];
      if (!last) return true;
      return (
        last.status === 'expired' &&
        currentDay >= (last.closedAtDay ?? last.expiresAtDay) + GOV_MOU_REISSUE_COOLDOWN_DAYS
      );
    })
    // Instansi yang belum pernah bersurat didahulukan, lalu yang syaratnya paling ringan
    .sort(
      (a, b) =>
        Number(Boolean(gov.letters[a.id])) - Number(Boolean(gov.letters[b.id])) ||
        getGovMouOfferRule(a.id).minTrips - getGovMouOfferRule(b.id).minTrips ||
        a.id.localeCompare(b.id)
    );

  for (const contract of candidates) {
    const check = evaluateGovMouConditions(state, contract, getBundle);
    if (!check.allMet || check.isAlreadyOpen) continue;
    gov.letterSeq += 1;
    const letter: GovMouLetter = {
      contractId: contract.id,
      letterNo: buildLetterNo(contract, state.company.code, gov.letterSeq, currentDay),
      status: 'open',
      issuedAtDay: currentDay,
      expiresAtDay: currentDay + getGovMouOfferRule(contract.id).validDays,
    };
    gov.letters[contract.id] = letter;
    result.issued.push({ ...letter });
    break;
  }
  return result;
}

/** Bekukan surat selama catch-up offline agar tawaran tidak hangus saat pemain pergi */
export function pauseGovMouLetters(state: GameState): GameState {
  return { ...state, govCoop: { ...ensureGovCoopState(state), lettersPaused: true } };
}

/** Cairkan surat setelah catch-up: sisa hari berlaku sama seperti saat pemain pergi */
export function resumeGovMouLetters(state: GameState, pausedAtSimSec: number): GameState {
  const gov = ensureGovCoopState(state);
  delete gov.lettersPaused;
  const daysAway = Math.floor(state.simTimeSec / 86_400) - Math.floor(pausedAtSimSec / 86_400);
  if (daysAway > 0) {
    for (const letter of Object.values(gov.letters)) {
      if (letter.status === 'open') letter.expiresAtDay += daysAway;
    }
  }
  return { ...state, govCoop: gov };
}
