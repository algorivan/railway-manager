import { CARRIAGE_CATALOG } from './javaData';
import type {
  DiningCategory,
  DiningMenuItemSpec,
  DiningState,
  DiningVendorSpec,
  GameState,
  Trainset,
} from './types';

export const STARTER_DINING_VENDOR_ID = 'reska_dapur';

export const DEFAULT_STARTER_MENU_IDS: string[] = [
  'nasi_goreng_parahyangan',
  'teh_manis_hangat',
  'pop_mie_kuah',
];

export const DINING_VENDORS: DiningVendorSpec[] = [
  {
    id: 'reska_dapur',
    name: 'Dapur Reska Nusantara',
    tagline: 'Katering Resmi Kereta Makan',
    originCity: 'Jakarta',
    accentColor: '#005a9c',
    badgeText: 'RSK',
    logoPath: '/assets/dining/vendor-reska.webp',
    partnershipFee: 0,
    dailyLicenseFee: 0,
    isStarter: true,
    reputationBoost: 0,
  },
  {
    id: 'sosro',
    name: 'Tehbotol Sosro',
    tagline: 'Minuman Teh Legendaris Indonesia',
    originCity: 'Slawi',
    accentColor: '#15803d',
    badgeText: 'SSR',
    logoPath: '/assets/dining/vendor-sosro.webp',
    partnershipFee: 220_000_000,
    dailyLicenseFee: 12_000_000,
    reputationBoost: 0.4,
  },
  {
    id: 'holland_bakery',
    name: 'Holland Bakery',
    tagline: 'Roti & Jajanan Klasik Nusantara',
    originCity: 'Jakarta',
    accentColor: '#1d4ed8',
    badgeText: 'HBK',
    logoPath: '/assets/dining/vendor-holland.webp',
    partnershipFee: 300_000_000,
    dailyLicenseFee: 16_000_000,
    reputationBoost: 0.6,
  },
  {
    id: 'kopi_kenangan',
    name: 'Kopi Kenangan',
    tagline: 'Kopi Susu & Pastry Kekinian',
    originCity: 'Jakarta',
    accentColor: '#78350f',
    badgeText: 'KKN',
    logoPath: '/assets/dining/vendor-kopi-kenangan.webp',
    partnershipFee: 350_000_000,
    dailyLicenseFee: 19_000_000,
    reputationBoost: 0.8,
  },
  {
    id: 'bakmi_gm',
    name: 'Bakmi GM',
    tagline: 'Bakmi & Pangsit Ikonik Sejak 1959',
    originCity: 'Jakarta',
    accentColor: '#dc2626',
    badgeText: 'BGM',
    logoPath: '/assets/dining/vendor-bakmi-gm.webp',
    partnershipFee: 400_000_000,
    dailyLicenseFee: 22_000_000,
    reputationBoost: 0.9,
  },
  {
    id: 'hokben',
    name: 'HokBen Express',
    tagline: 'Bento Lokal Favorit Keluarga',
    originCity: 'Jakarta',
    accentColor: '#d97706',
    badgeText: 'HBN',
    logoPath: '/assets/dining/vendor-hokben.webp',
    partnershipFee: 450_000_000,
    dailyLicenseFee: 25_000_000,
    reputationBoost: 1.0,
  },
  {
    id: 'rm_sederhana',
    name: 'RM Sederhana Express',
    tagline: 'Masakan Padang Autentik Premium',
    originCity: 'Padang',
    accentColor: '#b45309',
    badgeText: 'SDH',
    logoPath: '/assets/dining/vendor-sederhana.webp',
    partnershipFee: 550_000_000,
    dailyLicenseFee: 32_000_000,
    reputationBoost: 1.2,
  },
];

export const DINING_VENDOR_BY_ID: Record<string, DiningVendorSpec> = Object.fromEntries(
  DINING_VENDORS.map((v) => [v.id, v])
);

export const DINING_MENU_ITEMS: DiningMenuItemSpec[] = [
  // Dapur Reska Nusantara (Starter)
  {
    id: 'nasi_goreng_parahyangan',
    vendorId: 'reska_dapur',
    name: 'Nasi Goreng Parahyangan',
    category: 'heavy',
    imagePath: '/assets/dining/menu-nasi-goreng-parahyangan.webp',
    sellPrice: 38_000,
    unitCost: 16_000,
    baseAttachRate: 0.14,
    comfortBonus: 1,
    classAffinity: { economy: 1.05, executive: 1.0, luxury: 0.75 },
    tag: 'Legendaris KA',
  },
  {
    id: 'teh_manis_hangat',
    vendorId: 'reska_dapur',
    name: 'Teh Manis Hangat',
    category: 'drink',
    imagePath: '/assets/dining/menu-teh-manis-hangat.webp',
    sellPrice: 12_000,
    unitCost: 3_500,
    baseAttachRate: 0.22,
    comfortBonus: 0,
    classAffinity: { economy: 1.2, executive: 0.9, luxury: 0.6 },
    tag: 'Ekonomis',
  },
  {
    id: 'pop_mie_kuah',
    vendorId: 'reska_dapur',
    name: 'Mie Cup Kuah Panas',
    category: 'snack',
    imagePath: '/assets/dining/menu-mie-cup-kuah.webp',
    sellPrice: 18_000,
    unitCost: 7_500,
    baseAttachRate: 0.16,
    comfortBonus: 0,
    classAffinity: { economy: 1.35, executive: 0.65, luxury: 0.3 },
    tag: 'Favorit Ekonomi',
  },

  // Tehbotol Sosro
  {
    id: 'sosro_tehbotol',
    vendorId: 'sosro',
    name: 'Tehbotol Sosro Original',
    category: 'drink',
    imagePath: '/assets/dining/menu-tehbotol-sosro.webp',
    sellPrice: 15_000,
    unitCost: 5_500,
    baseAttachRate: 0.28,
    comfortBonus: 1,
    classAffinity: { economy: 1.25, executive: 1.1, luxury: 0.8 },
    tag: 'Volume Tinggi',
  },
  {
    id: 'sosro_fruit_tea',
    vendorId: 'sosro',
    name: 'Fruit Tea Blackcurrant',
    category: 'drink',
    imagePath: '/assets/dining/menu-fruit-tea.webp',
    sellPrice: 16_000,
    unitCost: 6_000,
    baseAttachRate: 0.21,
    comfortBonus: 0,
    classAffinity: { economy: 1.3, executive: 0.85, luxury: 0.45 },
    tag: 'Segar',
  },

  // Holland Bakery
  {
    id: 'holland_lemper',
    vendorId: 'holland_bakery',
    name: 'Lemper Ayam Spesial',
    category: 'snack',
    imagePath: '/assets/dining/menu-lemper-ayam.webp',
    sellPrice: 20_000,
    unitCost: 8_500,
    baseAttachRate: 0.22,
    comfortBonus: 1,
    classAffinity: { economy: 1.15, executive: 1.15, luxury: 0.85 },
    tag: 'Best Seller',
  },
  {
    id: 'holland_roti_abon',
    vendorId: 'holland_bakery',
    name: 'Roti Abon Sapi',
    category: 'snack',
    imagePath: '/assets/dining/menu-roti-abon.webp',
    sellPrice: 24_000,
    unitCost: 10_000,
    baseAttachRate: 0.19,
    comfortBonus: 1,
    classAffinity: { economy: 0.95, executive: 1.2, luxury: 0.95 },
    tag: 'Praktis',
  },
  {
    id: 'holland_danish',
    vendorId: 'holland_bakery',
    name: 'Danish Cokelat Premium',
    category: 'snack',
    imagePath: '/assets/dining/menu-danish-cokelat.webp',
    sellPrice: 30_000,
    unitCost: 12_500,
    baseAttachRate: 0.16,
    comfortBonus: 2,
    classAffinity: { economy: 0.55, executive: 1.3, luxury: 1.45 },
    tag: 'Eksekutif',
  },

  // Kopi Kenangan
  {
    id: 'kenangan_mantan',
    vendorId: 'kopi_kenangan',
    name: 'Kopi Kenangan Mantan',
    category: 'drink',
    imagePath: '/assets/dining/menu-kopi-susu-gula-aren.webp',
    sellPrice: 28_000,
    unitCost: 10_500,
    baseAttachRate: 0.26,
    comfortBonus: 1,
    classAffinity: { economy: 1.0, executive: 1.35, luxury: 1.25 },
    tag: 'Kopi Susu',
  },
  {
    id: 'kenangan_americano',
    vendorId: 'kopi_kenangan',
    name: 'Arabika Americano Dingin',
    category: 'drink',
    imagePath: '/assets/dining/menu-americano.webp',
    sellPrice: 26_000,
    unitCost: 9_000,
    baseAttachRate: 0.2,
    comfortBonus: 1,
    classAffinity: { economy: 0.65, executive: 1.35, luxury: 1.5 },
    tag: 'Margin 65%',
  },
  {
    id: 'kenangan_croissant',
    vendorId: 'kopi_kenangan',
    name: 'Butter Croissant Hangat',
    category: 'snack',
    imagePath: '/assets/dining/menu-croissant.webp',
    sellPrice: 30_000,
    unitCost: 12_500,
    baseAttachRate: 0.17,
    comfortBonus: 2,
    classAffinity: { economy: 0.55, executive: 1.25, luxury: 1.55 },
    tag: 'Teman Kopi',
  },

  // Bakmi GM
  {
    id: 'bakmigm_spesial',
    vendorId: 'bakmi_gm',
    name: 'Bakmi Spesial GM',
    category: 'heavy',
    imagePath: '/assets/dining/menu-bakmi-spesial.webp',
    sellPrice: 48_000,
    unitCost: 21_500,
    baseAttachRate: 0.2,
    comfortBonus: 2,
    classAffinity: { economy: 0.95, executive: 1.3, luxury: 1.1 },
    tag: 'Ikonik',
  },
  {
    id: 'bakmigm_pangsit',
    vendorId: 'bakmi_gm',
    name: 'Pangsit Goreng Isi 5',
    category: 'snack',
    imagePath: '/assets/dining/menu-pangsit-goreng.webp',
    sellPrice: 28_000,
    unitCost: 11_000,
    baseAttachRate: 0.23,
    comfortBonus: 1,
    classAffinity: { economy: 1.15, executive: 1.25, luxury: 1.0 },
    tag: 'Renyah',
  },
  {
    id: 'bakmigm_teh_tarik',
    vendorId: 'bakmi_gm',
    name: 'Es Teh Tarik GM',
    category: 'drink',
    imagePath: '/assets/dining/menu-es-teh-tarik.webp',
    sellPrice: 20_000,
    unitCost: 7_000,
    baseAttachRate: 0.21,
    comfortBonus: 1,
    classAffinity: { economy: 1.1, executive: 1.15, luxury: 0.85 },
    tag: 'Manis Gurih',
  },

  // HokBen Express
  {
    id: 'hokben_bento_special',
    vendorId: 'hokben',
    name: 'Bento Special Chicken Katsu',
    category: 'heavy',
    imagePath: '/assets/dining/menu-bento-chicken-katsu.webp',
    sellPrice: 58_000,
    unitCost: 27_500,
    baseAttachRate: 0.19,
    comfortBonus: 2,
    classAffinity: { economy: 0.65, executive: 1.35, luxury: 1.45 },
    tag: 'Premium Bento',
  },
  {
    id: 'hokben_egg_roll',
    vendorId: 'hokben',
    name: 'Paket Egg Chicken Roll',
    category: 'heavy',
    imagePath: '/assets/dining/menu-egg-chicken-roll.webp',
    sellPrice: 46_000,
    unitCost: 21_000,
    baseAttachRate: 0.21,
    comfortBonus: 1,
    classAffinity: { economy: 1.0, executive: 1.25, luxury: 1.0 },
    tag: 'Favorit Keluarga',
  },
  {
    id: 'hokben_ocha',
    vendorId: 'hokben',
    name: 'Cold Ocha Botol',
    category: 'drink',
    imagePath: '/assets/dining/menu-cold-ocha.webp',
    sellPrice: 18_000,
    unitCost: 6_500,
    baseAttachRate: 0.22,
    comfortBonus: 1,
    classAffinity: { economy: 0.9, executive: 1.25, luxury: 1.2 },
    tag: 'Bebas Gula',
  },

  // RM Sederhana Express
  {
    id: 'sederhana_rendang',
    vendorId: 'rm_sederhana',
    name: 'Nasi Rendang Daging Sapi',
    category: 'heavy',
    imagePath: '/assets/dining/menu-nasi-rendang-padang.webp',
    sellPrice: 66_000,
    unitCost: 31_000,
    baseAttachRate: 0.2,
    comfortBonus: 3,
    classAffinity: { economy: 0.55, executive: 1.4, luxury: 1.65 },
    tag: 'Laba Tertinggi',
  },
  {
    id: 'sederhana_ayam_pop',
    vendorId: 'rm_sederhana',
    name: 'Nasi Ayam Pop Sambal Ijo',
    category: 'heavy',
    imagePath: '/assets/dining/menu-ayam-pop.webp',
    sellPrice: 54_000,
    unitCost: 24_500,
    baseAttachRate: 0.21,
    comfortBonus: 2,
    classAffinity: { economy: 0.85, executive: 1.35, luxury: 1.25 },
    tag: 'Nusantara',
  },
  {
    id: 'sederhana_teh_talua',
    vendorId: 'rm_sederhana',
    name: 'Teh Talua Hangat',
    category: 'drink',
    imagePath: '/assets/dining/menu-teh-talua.webp',
    sellPrice: 24_000,
    unitCost: 9_000,
    baseAttachRate: 0.16,
    comfortBonus: 1,
    classAffinity: { economy: 0.7, executive: 1.25, luxury: 1.35 },
    tag: 'Khas Minang',
  },
];

export const DINING_MENU_BY_ID: Record<string, DiningMenuItemSpec> = Object.fromEntries(
  DINING_MENU_ITEMS.map((item) => [item.id, item])
);

export const DINING_CATEGORY_LABEL: Record<DiningCategory, string> = {
  heavy: 'Makanan Berat',
  drink: 'Minuman',
  snack: 'Camilan',
};

export function createInitialDiningState(): DiningState {
  return {
    partneredVendorIds: [STARTER_DINING_VENDOR_ID],
    todayGrossRevenue: 0,
    todayCogs: 0,
    todayNetProfit: 0,
    todayUnitsSold: 0,
    lifetimeGrossRevenue: 0,
    lifetimeNetProfit: 0,
    lifetimeUnitsSold: 0,
    todaySalesByVendor: {},
    todaySalesByItem: {},
  };
}

export function ensureDiningState(state: Pick<GameState, 'dining'>): DiningState {
  const raw = state.dining;
  const partnered = new Set<string>(raw?.partneredVendorIds ?? []);
  partnered.add(STARTER_DINING_VENDOR_ID);
  const validPartnered = Array.from(partnered).filter((id) => Boolean(DINING_VENDOR_BY_ID[id]));
  return {
    partneredVendorIds: validPartnered,
    todayGrossRevenue: raw?.todayGrossRevenue ?? 0,
    todayCogs: raw?.todayCogs ?? 0,
    todayNetProfit: raw?.todayNetProfit ?? 0,
    todayUnitsSold: raw?.todayUnitsSold ?? 0,
    lifetimeGrossRevenue: raw?.lifetimeGrossRevenue ?? 0,
    lifetimeNetProfit: raw?.lifetimeNetProfit ?? 0,
    lifetimeUnitsSold: raw?.lifetimeUnitsSold ?? 0,
    todaySalesByVendor: raw?.todaySalesByVendor ?? {},
    todaySalesByItem: raw?.todaySalesByItem ?? {},
  };
}

export function getVendorMenuItems(vendorId: string): DiningMenuItemSpec[] {
  return DINING_MENU_ITEMS.filter((item) => item.vendorId === vendorId);
}

export function getPartneredMenuItems(state: Pick<GameState, 'dining'>): DiningMenuItemSpec[] {
  const dining = ensureDiningState(state);
  const allowed = new Set(dining.partneredVendorIds);
  return DINING_MENU_ITEMS.filter((item) => allowed.has(item.vendorId));
}

export function getDailyDiningVendorFees(state: Pick<GameState, 'dining'>): number {
  const dining = ensureDiningState(state);
  return dining.partneredVendorIds.reduce(
    (sum, id) => sum + (DINING_VENDOR_BY_ID[id]?.dailyLicenseFee ?? 0),
    0
  );
}

/**
 * Returns max menu slots supported by the trainset's dining cars.
 * M1_DINING = 6 slots (full kitchen), MP_DINING_POWER = 4 slots (half café), capped at 8.
 */
export function getTrainDiningCapacity(carriageSpecIds: string[]): number {
  let slots = 0;
  for (const specId of carriageSpecIds) {
    const role = CARRIAGE_CATALOG[specId]?.role;
    if (role === 'dining') slots += 6;
    else if (role === 'dining_power') slots += 4;
  }
  return Math.min(8, slots);
}

export function getTrainEffectiveDiningMenuIds(
  state: Pick<GameState, 'dining'>,
  train: Pick<Trainset, 'carriageSpecIds' | 'diningMenuItemIds'>
): string[] {
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  if (capacity <= 0) return [];
  const dining = ensureDiningState(state);
  const allowedVendors = new Set(dining.partneredVendorIds);
  const source =
    train.diningMenuItemIds === undefined ? DEFAULT_STARTER_MENU_IDS : train.diningMenuItemIds;
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const id of source) {
    if (seen.has(id)) continue;
    const spec = DINING_MENU_BY_ID[id];
    if (!spec || !allowedVendors.has(spec.vendorId)) continue;
    seen.add(id);
    valid.push(id);
    if (valid.length >= capacity) break;
  }
  return valid;
}

export interface TrainDiningSummary {
  hasDining: boolean;
  capacity: number;
  selectedIds: string[];
  items: DiningMenuItemSpec[];
  hasCompleteTrio: boolean;
  comfortBonus: number;
  avgMarginPct: number;
  vendorIds: string[];
}

export function computeTrainDiningSummary(
  state: Pick<GameState, 'dining'>,
  train: Pick<Trainset, 'carriageSpecIds' | 'diningMenuItemIds'>
): TrainDiningSummary {
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  if (capacity <= 0) {
    return {
      hasDining: false,
      capacity: 0,
      selectedIds: [],
      items: [],
      hasCompleteTrio: false,
      comfortBonus: 0,
      avgMarginPct: 0,
      vendorIds: [],
    };
  }
  const selectedIds = getTrainEffectiveDiningMenuIds(state, train);
  const items = selectedIds
    .map((id) => DINING_MENU_BY_ID[id])
    .filter((item): item is DiningMenuItemSpec => Boolean(item));
  const cats = new Set(items.map((i) => i.category));
  const hasCompleteTrio = cats.has('heavy') && cats.has('drink') && cats.has('snack');
  const rawComfort =
    items.reduce((sum, item) => sum + item.comfortBonus, 0) + (hasCompleteTrio ? 2 : 0);
  const comfortBonus = Math.min(6, Math.round(rawComfort * 0.55));
  const avgMarginPct =
    items.length > 0
      ? Math.round(
          (items.reduce((s, i) => s + (i.sellPrice - i.unitCost) / i.sellPrice, 0) / items.length) *
            100
        )
      : 0;
  const vendorIds = Array.from(new Set(items.map((i) => i.vendorId)));
  return {
    hasDining: true,
    capacity,
    selectedIds,
    items,
    hasCompleteTrio,
    comfortBonus,
    avgMarginPct,
    vendorIds,
  };
}

export interface LegDiningSalesResult {
  grossRevenue: number;
  cogs: number;
  netProfit: number;
  unitsSold: number;
  comfortBonus: number;
  salesByVendor: Record<string, { units: number; revenue: number; profit: number }>;
  salesByItem: Record<string, { units: number; revenue: number; profit: number }>;
}

/**
 * Computes realistic F&B sales on a leg based on the trainset's selected dining menu,
 * passenger classes onboard, segment share of total route distance (eliminating multi-segment 21x inflation!),
 * and menu variety (Paket Komplit synergy).
 * When `routeTotalDistanceKm` is provided, scales units proportionally to `segKm / routeTotalDistanceKm`
 * and books `cycleMultiplier` (default 7 for Weekly Financial Cycle) so summing across all segments equals
 * exactly 1x realistic trip F&B attach per physical run.
 */
export function computeLegDiningSales(
  state: Pick<GameState, 'dining'>,
  train: Pick<Trainset, 'carriageSpecIds' | 'diningMenuItemIds'>,
  boarded: { economy: number; executive: number; luxury: number },
  segmentDistanceKm: number,
  routeTotalDistanceKm?: number,
  cycleMultiplier = 1
): LegDiningSalesResult {
  const summary = computeTrainDiningSummary(state, train);
  if (!summary.hasDining || summary.items.length === 0) {
    return {
      grossRevenue: 0,
      cogs: 0,
      netProfit: 0,
      unitsSold: 0,
      comfortBonus: 0,
      salesByVendor: {},
      salesByItem: {},
    };
  }

  const effectiveTripKm =
    routeTotalDistanceKm && routeTotalDistanceKm > 0 ? routeTotalDistanceKm : segmentDistanceKm;
  const segShare =
    routeTotalDistanceKm && routeTotalDistanceKm > 0
      ? Math.min(1, Math.max(0.015, segmentDistanceKm / Math.max(10, routeTotalDistanceKm)))
      : 1;
  const distFactor = Math.min(1.45, effectiveTripKm / 200 + 0.35);
  const trioMult = summary.hasCompleteTrio ? 1.12 : 1.0;

  // Count how many items share each category to model mild cannibalization when stacking same category
  const catCounts: Record<DiningCategory, number> = { heavy: 0, drink: 0, snack: 0 };
  for (const item of summary.items) {
    catCounts[item.category] += 1;
  }

  let grossRevenue = 0;
  let cogs = 0;
  let unitsSold = 0;
  const salesByVendor: Record<string, { units: number; revenue: number; profit: number }> = {};
  const salesByItem: Record<string, { units: number; revenue: number; profit: number }> = {};

  for (const item of summary.items) {
    const sameCatCount = Math.max(1, catCounts[item.category]);
    // Adding a 2nd item in the same category increases total category capture, with diminishing share per item
    const splitFactor = 1 / Math.pow(sameCatCount, 0.58);
    const weightedPax =
      boarded.economy * item.classAffinity.economy +
      boarded.executive * item.classAffinity.executive * 1.45 +
      boarded.luxury * item.classAffinity.luxury * 2.1;

    const rawUnits =
      weightedPax * item.baseAttachRate * distFactor * trioMult * splitFactor * segShare * cycleMultiplier;
    const units = Math.round(rawUnits);
    if (units <= 0) continue;

    const itemRev = units * item.sellPrice;
    const itemCost = units * item.unitCost;
    const itemProfit = itemRev - itemCost;

    grossRevenue += itemRev;
    cogs += itemCost;
    unitsSold += units;

    const prevItem = salesByItem[item.id] ?? { units: 0, revenue: 0, profit: 0 };
    salesByItem[item.id] = {
      units: prevItem.units + units,
      revenue: prevItem.revenue + itemRev,
      profit: prevItem.profit + itemProfit,
    };

    const prevVendor = salesByVendor[item.vendorId] ?? { units: 0, revenue: 0, profit: 0 };
    salesByVendor[item.vendorId] = {
      units: prevVendor.units + units,
      revenue: prevVendor.revenue + itemRev,
      profit: prevVendor.profit + itemProfit,
    };
  }

  return {
    grossRevenue,
    cogs,
    netProfit: grossRevenue - cogs,
    unitsSold,
    comfortBonus: summary.comfortBonus,
    salesByVendor,
    salesByItem,
  };
}

export function buildDiningPresetMenuIds(
  state: Pick<GameState, 'dining'>,
  train: Pick<Trainset, 'carriageSpecIds'>,
  preset: 'komplit' | 'eksekutif' | 'hemat'
): string[] {
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  if (capacity <= 0) return [];
  const available = getPartneredMenuItems(state);
  if (available.length === 0) return [];

  const scoreItem = (item: DiningMenuItemSpec): number => {
    const profit = item.sellPrice - item.unitCost;
    if (preset === 'eksekutif') {
      return profit * (item.classAffinity.executive + item.classAffinity.luxury) + item.comfortBonus * 12_000;
    }
    if (preset === 'hemat') {
      return item.baseAttachRate * item.classAffinity.economy * profit * 1.8;
    }
    // komplit: balanced high profit & attach rate across all classes
    return profit * item.baseAttachRate * (item.classAffinity.economy + item.classAffinity.executive);
  };

  const sorted = [...available].sort((a, b) => scoreItem(b) - scoreItem(a));
  const picked: string[] = [];
  const pickedSet = new Set<string>();

  // First guarantee at least 1 heavy, 1 drink, 1 snack if partnered vendors offer them
  const categories: DiningCategory[] = ['heavy', 'drink', 'snack'];
  for (const cat of categories) {
    if (picked.length >= capacity) break;
    const bestInCat = sorted.find((i) => i.category === cat && !pickedSet.has(i.id));
    if (bestInCat) {
      picked.push(bestInCat.id);
      pickedSet.add(bestInCat.id);
    }
  }
  for (const item of sorted) {
    if (picked.length >= capacity) break;
    if (pickedSet.has(item.id)) continue;
    picked.push(item.id);
    pickedSet.add(item.id);
  }
  return picked;
}
