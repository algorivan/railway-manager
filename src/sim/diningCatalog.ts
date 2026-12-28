import { CARRIAGE_CATALOG } from './javaData';
import type {
  DiningCategory,
  DiningMenuItemSpec,
  DiningMenuPreset,
  DiningPerishability,
  DiningState,
  DiningVendorSpec,
  GameState,
  Route,
  Trainset,
} from './types';

export const STARTER_DINING_VENDOR_ID = 'reska_dapur';
export const DEFAULT_DINING_PRESET_ID = 'default_reska';

export const DEFAULT_STARTER_MENU_IDS: string[] = [
  'nasi_goreng_parahyangan',
  'teh_manis_hangat',
  'pop_mie_kuah',
];

export const SPOILAGE_COST_RATE: Record<DiningPerishability, number> = {
  high: 0.42,
  medium: 0.2,
  low: 0.05,
};

export const PERISHABILITY_LABEL: Record<DiningPerishability, string> = {
  high: 'Segar · Basi Tinggi',
  medium: 'Sedang',
  low: 'Awet · Aman',
};

export const DINING_VENDORS: DiningVendorSpec[] = [
  {
    id: 'reska_dapur',
    name: 'Dapur Nusantara',
    tagline: 'Katering Resmi Kereta Makan',
    originCity: 'Jakarta',
    accentColor: '#005a9c',
    badgeText: 'DPN',
    logoPath: '/assets/dining/vendor-dapur-nusantara.webp',
    partnershipFee: 0,
    dailyLicenseFee: 0,
    isStarter: true,
    reputationBoost: 0,
  },
  {
    id: 'sosro',
    name: 'Teh Botol Sorso',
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
    name: 'Honlad Bakery',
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
    name: 'Kopi Kangenan',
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
    name: 'Bakmi MG',
    tagline: 'Bakmi & Pangsit Ikonik Sejak 1959',
    originCity: 'Jakarta',
    accentColor: '#dc2626',
    badgeText: 'BMG',
    logoPath: '/assets/dining/vendor-bakmi-gm.webp',
    partnershipFee: 400_000_000,
    dailyLicenseFee: 22_000_000,
    reputationBoost: 0.9,
  },
  {
    id: 'hokben',
    name: 'Hobken Express',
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
    name: 'RM Sedarhena Express',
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
  // Dapur Nusantara (Starter)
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
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'mid',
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
    perishability: 'medium',
    servingTemp: 'hot',
    priceTier: 'budget',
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
    perishability: 'low',
    servingTemp: 'hot',
    priceTier: 'budget',
    tag: 'Favorit Ekonomi',
  },

  // Teh Botol Sorso
  {
    id: 'sosro_tehbotol',
    vendorId: 'sosro',
    name: 'Teh Botol Sorso Original',
    category: 'drink',
    imagePath: '/assets/dining/menu-tehbotol-sosro.webp',
    sellPrice: 15_000,
    unitCost: 5_500,
    baseAttachRate: 0.28,
    comfortBonus: 1,
    classAffinity: { economy: 1.25, executive: 1.1, luxury: 0.8 },
    perishability: 'low',
    servingTemp: 'cold',
    priceTier: 'budget',
    tag: 'Volume Tinggi',
  },
  {
    id: 'sosro_fruit_tea',
    vendorId: 'sosro',
    name: 'Fruti Tea Blackcurrant',
    category: 'drink',
    imagePath: '/assets/dining/menu-fruit-tea.webp',
    sellPrice: 16_000,
    unitCost: 6_000,
    baseAttachRate: 0.21,
    comfortBonus: 0,
    classAffinity: { economy: 1.3, executive: 0.85, luxury: 0.45 },
    perishability: 'low',
    servingTemp: 'cold',
    priceTier: 'budget',
    tag: 'Segar',
  },

  // Honlad Bakery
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
    perishability: 'medium',
    servingTemp: 'ambient',
    priceTier: 'budget',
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
    perishability: 'medium',
    servingTemp: 'ambient',
    priceTier: 'mid',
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
    perishability: 'high',
    servingTemp: 'ambient',
    priceTier: 'premium',
    tag: 'Eksekutif',
  },

  // Kopi Kangenan
  {
    id: 'kenangan_mantan',
    vendorId: 'kopi_kenangan',
    name: 'Kopi Kangenan Mantan',
    category: 'drink',
    imagePath: '/assets/dining/menu-kopi-susu-gula-aren.webp',
    sellPrice: 28_000,
    unitCost: 10_500,
    baseAttachRate: 0.26,
    comfortBonus: 1,
    classAffinity: { economy: 1.0, executive: 1.35, luxury: 1.25 },
    perishability: 'medium',
    servingTemp: 'cold',
    priceTier: 'mid',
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
    perishability: 'medium',
    servingTemp: 'cold',
    priceTier: 'mid',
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
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'premium',
    tag: 'Teman Kopi',
  },

  // Bakmi MG
  {
    id: 'bakmigm_spesial',
    vendorId: 'bakmi_gm',
    name: 'Bakmi Spesial MG',
    category: 'heavy',
    imagePath: '/assets/dining/menu-bakmi-spesial.webp',
    sellPrice: 48_000,
    unitCost: 21_500,
    baseAttachRate: 0.2,
    comfortBonus: 2,
    classAffinity: { economy: 0.95, executive: 1.3, luxury: 1.1 },
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'premium',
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
    perishability: 'medium',
    servingTemp: 'ambient',
    priceTier: 'mid',
    tag: 'Renyah',
  },
  {
    id: 'bakmigm_teh_tarik',
    vendorId: 'bakmi_gm',
    name: 'Es Teh Tarik MG',
    category: 'drink',
    imagePath: '/assets/dining/menu-es-teh-tarik.webp',
    sellPrice: 20_000,
    unitCost: 7_000,
    baseAttachRate: 0.21,
    comfortBonus: 1,
    classAffinity: { economy: 1.1, executive: 1.15, luxury: 0.85 },
    perishability: 'medium',
    servingTemp: 'cold',
    priceTier: 'mid',
    tag: 'Manis Gurih',
  },

  // Hobken Express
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
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'premium',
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
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'mid',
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
    perishability: 'low',
    servingTemp: 'cold',
    priceTier: 'budget',
    tag: 'Bebas Gula',
  },

  // RM Sedarhena Express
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
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'premium',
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
    perishability: 'high',
    servingTemp: 'hot',
    priceTier: 'premium',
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
    perishability: 'medium',
    servingTemp: 'hot',
    priceTier: 'mid',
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

export function createDefaultDiningPreset(): DiningMenuPreset {
  return {
    id: DEFAULT_DINING_PRESET_ID,
    name: 'Paket Default',
    itemIds: [...DEFAULT_STARTER_MENU_IDS],
    isDefault: true,
  };
}

export function createInitialDiningState(): DiningState {
  return {
    partneredVendorIds: [STARTER_DINING_VENDOR_ID],
    presets: [createDefaultDiningPreset()],
    routePresetMap: {},
    todayGrossRevenue: 0,
    todayCogs: 0,
    todaySpoilageCost: 0,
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
  const rawPresets = raw?.presets && raw.presets.length > 0 ? raw.presets : [createDefaultDiningPreset()];
  const hasDefault = rawPresets.some((p) => p.id === DEFAULT_DINING_PRESET_ID || p.isDefault);
  const normalizedPresets: DiningMenuPreset[] = hasDefault
    ? rawPresets.map((p) => ({
        ...p,
        // Older saves stored the starter preset under a longer, retired name
        name:
          p.id === DEFAULT_DINING_PRESET_ID && p.name.startsWith('Paket Default ')
            ? createDefaultDiningPreset().name
            : p.name,
        itemIds: p.itemIds.filter((id) => {
          const spec = DINING_MENU_BY_ID[id];
          return Boolean(spec && partnered.has(spec.vendorId));
        }),
      }))
    : [createDefaultDiningPreset(), ...rawPresets];

  const validPresetIds = new Set(normalizedPresets.map((p) => p.id));
  const rawMap = raw?.routePresetMap ?? {};
  const cleanRouteMap: Record<string, string> = {};
  for (const [rid, pid] of Object.entries(rawMap)) {
    if (validPresetIds.has(pid)) {
      cleanRouteMap[rid] = pid;
    }
  }

  return {
    partneredVendorIds: validPartnered,
    presets: normalizedPresets,
    routePresetMap: cleanRouteMap,
    todayGrossRevenue: raw?.todayGrossRevenue ?? 0,
    todayCogs: raw?.todayCogs ?? 0,
    todaySpoilageCost: raw?.todaySpoilageCost ?? 0,
    todayNetProfit: raw?.todayNetProfit ?? 0,
    todayUnitsSold: raw?.todayUnitsSold ?? 0,
    lifetimeGrossRevenue: raw?.lifetimeGrossRevenue ?? 0,
    lifetimeNetProfit: raw?.lifetimeNetProfit ?? 0,
    lifetimeUnitsSold: raw?.lifetimeUnitsSold ?? 0,
    todaySalesByVendor: raw?.todaySalesByVendor ?? {},
    todaySalesByItem: raw?.todaySalesByItem ?? {},
  };
}

export function getDiningPresets(state: Pick<GameState, 'dining'>): DiningMenuPreset[] {
  return ensureDiningState(state).presets ?? [createDefaultDiningPreset()];
}

export function getRouteAllocatedDiningPreset(
  state: Pick<GameState, 'dining'>,
  routeId?: string | null
): DiningMenuPreset {
  const dining = ensureDiningState(state);
  const presets = dining.presets ?? [createDefaultDiningPreset()];
  const defaultPreset =
    presets.find((p) => p.id === DEFAULT_DINING_PRESET_ID || p.isDefault) ?? presets[0];
  if (!routeId) return defaultPreset;
  const mappedId = dining.routePresetMap?.[routeId];
  if (!mappedId) return defaultPreset;
  return presets.find((p) => p.id === mappedId) ?? defaultPreset;
}

export function getRoutesForDiningPreset(
  state: Pick<GameState, 'dining' | 'routes'>,
  presetId: string
): Route[] {
  const dining = ensureDiningState(state);
  const map = dining.routePresetMap ?? {};
  const isDefault = presetId === DEFAULT_DINING_PRESET_ID;
  return Object.values(state.routes).filter((r) => {
    const mapped = map[r.id];
    if (isDefault) return !mapped || mapped === presetId;
    return mapped === presetId;
  });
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

export function getTrainDiningFacilityType(carriageSpecIds: string[]): 'none' | 'hybrid_mp1' | 'full_m1' {
  let hasFull = false;
  let hasHybrid = false;
  for (const specId of carriageSpecIds) {
    const role = CARRIAGE_CATALOG[specId]?.role;
    if (role === 'dining') hasFull = true;
    else if (role === 'dining_power') hasHybrid = true;
  }
  if (hasFull) return 'full_m1';
  if (hasHybrid) return 'hybrid_mp1';
  return 'none';
}

export function getTrainEffectiveDiningMenuIds(
  state: Pick<GameState, 'dining'>,
  train: Pick<Trainset, 'carriageSpecIds' | 'diningMenuItemIds'> & { routeId?: string | null }
): string[] {
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  if (capacity <= 0) return [];
  const dining = ensureDiningState(state);
  const allowedVendors = new Set(dining.partneredVendorIds);

  // Resolution order:
  // 1) Explicit route-level preset allocation (new Restorasi preset->route flow)
  // 2) Legacy train-level override (for backward compatibility & existing tests)
  // 3) Default starter preset (Paket Default)
  let source: string[];
  const mappedPresetId = train.routeId ? dining.routePresetMap?.[train.routeId] : undefined;
  if (mappedPresetId) {
    const preset = (dining.presets ?? []).find((p) => p.id === mappedPresetId);
    source = preset ? preset.itemIds : DEFAULT_STARTER_MENU_IDS;
  } else if (train.diningMenuItemIds !== undefined) {
    source = train.diningMenuItemIds;
  } else {
    const defPreset = getRouteAllocatedDiningPreset(state, null);
    source = defPreset.itemIds.length > 0 ? defPreset.itemIds : DEFAULT_STARTER_MENU_IDS;
  }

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
  facilityType: 'none' | 'hybrid_mp1' | 'full_m1';
  capacity: number;
  selectedIds: string[];
  items: DiningMenuItemSpec[];
  activePresetId: string | null;
  activePresetName: string;
  hasCompleteTrio: boolean;
  comfortBonus: number;
  avgMarginPct: number;
  vendorIds: string[];
}

export function computeTrainDiningSummary(
  state: Pick<GameState, 'dining'>,
  train: Pick<Trainset, 'carriageSpecIds' | 'diningMenuItemIds'> & { routeId?: string | null }
): TrainDiningSummary {
  const capacity = getTrainDiningCapacity(train.carriageSpecIds);
  const facilityType = getTrainDiningFacilityType(train.carriageSpecIds);
  if (capacity <= 0) {
    return {
      hasDining: false,
      facilityType: 'none',
      capacity: 0,
      selectedIds: [],
      items: [],
      activePresetId: null,
      activePresetName: 'Tanpa Restorasi',
      hasCompleteTrio: false,
      comfortBonus: 0,
      avgMarginPct: 0,
      vendorIds: [],
    };
  }
  const dining = ensureDiningState(state);
  const mappedPresetId = train.routeId ? dining.routePresetMap?.[train.routeId] : undefined;
  const activePreset = mappedPresetId
    ? getRouteAllocatedDiningPreset(state, train.routeId)
    : train.diningMenuItemIds !== undefined
      ? null
      : getRouteAllocatedDiningPreset(state, null);

  const selectedIds = getTrainEffectiveDiningMenuIds(state, train);
  const items = selectedIds
    .map((id) => DINING_MENU_BY_ID[id])
    .filter((item): item is DiningMenuItemSpec => Boolean(item));
  const cats = new Set(items.map((i) => i.category));
  const hasCompleteTrio = cats.has('heavy') && cats.has('drink') && cats.has('snack');

  // Class-expectation guard: Executive/Luxury-dominant consists carrying ONLY budget items get muted comfort bonus
  let ecoSeats = 0;
  let premSeats = 0;
  for (const cid of train.carriageSpecIds) {
    const spec = CARRIAGE_CATALOG[cid];
    if (!spec) continue;
    if (spec.role === 'economy') ecoSeats += spec.seats;
    else if (spec.role === 'executive' || spec.role === 'luxury') premSeats += spec.seats;
  }
  const isPremiumDominant = premSeats > 0 && premSeats >= ecoSeats;
  const allBudgetOnly = items.length > 0 && items.every((i) => i.priceTier === 'budget');

  const rawComfort =
    items.reduce((sum, item) => sum + item.comfortBonus, 0) + (hasCompleteTrio ? 2 : 0);
  const rawBonus = Math.min(6, Math.round(rawComfort * 0.55));
  const comfortBonus = isPremiumDominant && allBudgetOnly ? Math.min(1, rawBonus) : rawBonus;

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
    facilityType,
    capacity,
    selectedIds,
    items,
    activePresetId: activePreset?.id ?? null,
    activePresetName: activePreset?.name ?? 'Menu Kustom Armada',
    hasCompleteTrio,
    comfortBonus,
    avgMarginPct,
    vendorIds,
  };
}

export interface LegDiningSalesResult {
  grossRevenue: number;
  cogs: number;
  spoilageCost: number;
  netProfit: number;
  unitsSold: number;
  comfortBonus: number;
  salesByVendor: Record<string, { units: number; revenue: number; profit: number }>;
  salesByItem: Record<string, { units: number; revenue: number; profit: number }>;
}

const DINING_TOURISM_IDS = new Set(['BD', 'YK', 'LPN', 'SLO', 'ML', 'MLK', 'SI', 'GRT', 'BWI', 'KTG', 'CP', 'PWT']);
const DINING_COMMUTER_IDS = new Set(['JAKK', 'MRI', 'THB', 'JNG', 'BKS', 'CKR', 'BOO', 'DP', 'TNG', 'TPK', 'SDA', 'WO']);

export interface DiningContextMultipliers {
  tripDurationMult: number;
  timeOfDayMult: number;
  corridorMult: number;
  facilityMult: number;
  totalContextMult: number;
}

/**
 * Computes item-specific contextual F&B demand multipliers across 4 dimensions:
 * 1. Route distance / trip duration (short commuter vs medium vs long-haul)
 * 2. Time-of-day craving (morning coffee/pastry, mealtime heavy, late-night warm food)
 * 3. Corridor archetype & terrain (tourism/highland, airport/business, price-sensitive commuter)
 * 4. Kitchen facility capability (M1 full kitchen vs MP1 hybrid mini-café)
 */
export function computeDiningItemContextMultipliers(
  item: DiningMenuItemSpec,
  opts: {
    tripDistanceKm: number;
    simTimeSec?: number;
    corridorArchetype?: 'commuter' | 'airport' | 'tourism' | 'intercity';
    isHighland?: boolean;
    facilityType: 'none' | 'hybrid_mp1' | 'full_m1';
  }
): DiningContextMultipliers {
  const distKm = Math.max(10, opts.tripDistanceKm);

  // 1. Trip Distance / Duration Fit
  let tripDurationMult = 1.0;
  if (distKm <= 95) {
    tripDurationMult = item.category === 'heavy' ? 0.3 : item.category === 'drink' ? 1.32 : 1.25;
  } else if (distKm <= 300) {
    tripDurationMult = item.category === 'heavy' ? 1.02 : item.category === 'drink' ? 1.06 : 1.08;
  } else {
    tripDurationMult = item.category === 'heavy' ? 1.42 : item.category === 'drink' ? 1.12 : 1.02;
  }

  // 2. Time-of-Day Craving (optional; defaults to neutral 1.0 if omitted)
  let timeOfDayMult = 1.0;
  if (typeof opts.simTimeSec === 'number') {
    const hour = ((opts.simTimeSec / 3600) % 24 + 24) % 24;
    if (hour >= 5 && hour < 10) {
      // Morning: coffee, hot drinks, bakery/snacks surge; heavy rice meals quieter
      if (item.vendorId === 'kopi_kenangan' || item.category === 'snack' || item.servingTemp === 'hot') {
        timeOfDayMult = item.category === 'heavy' ? 0.78 : 1.35;
      } else if (item.category === 'heavy') {
        timeOfDayMult = 0.72;
      }
    } else if ((hour >= 11 && hour < 15) || (hour >= 17.5 && hour < 21.5)) {
      // Lunch & Dinner peak: heavy meals surge + cold drinks
      timeOfDayMult = item.category === 'heavy' ? 1.38 : item.servingTemp === 'cold' ? 1.16 : 1.0;
    } else if (hour >= 21.5 || hour < 5) {
      // Night train: hot noodles/nasgor/hot drinks surge; cold drinks drop
      timeOfDayMult = item.servingTemp === 'hot' ? 1.4 : item.servingTemp === 'cold' ? 0.58 : 0.9;
    } else {
      // Afternoon snack & coffee break
      timeOfDayMult = item.category === 'snack' || item.category === 'drink' ? 1.15 : 0.92;
    }
  }

  // 3. Corridor Archetype & Terrain Affinity
  let corridorMult = 1.0;
  if (opts.corridorArchetype === 'commuter') {
    if (item.priceTier === 'premium') corridorMult = 0.45;
    else if (item.priceTier === 'budget') corridorMult = 1.22;
  } else if (opts.corridorArchetype === 'airport') {
    if (
      item.vendorId === 'kopi_kenangan' ||
      item.id === 'holland_danish' ||
      item.vendorId === 'hokben'
    ) {
      corridorMult = 1.24;
    } else if (item.id === 'pop_mie_kuah') {
      corridorMult = 0.65;
    }
  } else if (opts.corridorArchetype === 'tourism' || opts.isHighland) {
    if (item.servingTemp === 'hot' || item.id === 'nasi_goreng_parahyangan' || item.vendorId === 'hokben') {
      corridorMult = 1.22;
    } else {
      corridorMult = 1.08;
    }
  }

  // 4. Kitchen Facility Capability (M1 full kitchen vs MP1 hybrid café)
  let facilityMult = 1.0;
  if (opts.facilityType === 'full_m1') {
    facilityMult = item.category === 'heavy' ? 1.15 : 1.02;
  } else if (opts.facilityType === 'hybrid_mp1') {
    facilityMult = item.category === 'heavy' ? 0.78 : 1.12;
  }

  const totalContextMult = Number(
    (tripDurationMult * timeOfDayMult * corridorMult * facilityMult).toFixed(3)
  );
  return {
    tripDurationMult,
    timeOfDayMult,
    corridorMult,
    facilityMult,
    totalContextMult,
  };
}

function inferCorridorDiningArchetype(
  state: Partial<Pick<GameState, 'stations'>>,
  route?: Route | null
): { archetype: 'commuter' | 'airport' | 'tourism' | 'intercity'; isHighland: boolean } {
  if (!route) return { archetype: 'intercity', isHighland: false };
  const sids = route.stationIds;
  const stations = sids
    .map((id) => state.stations?.[id])
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  const isHighland = stations.some((s) => s.terrain === 'highland');
  if (sids.includes('BST')) return { archetype: 'airport', isHighland };
  if (
    route.totalDistanceKm <= 95 &&
    (sids.some((id) => DINING_COMMUTER_IDS.has(id)) ||
      stations.every((s) => s.stationClass === 'kecil'))
  ) {
    return { archetype: 'commuter', isHighland };
  }
  if (sids.some((id) => DINING_TOURISM_IDS.has(id)) || isHighland) {
    return { archetype: 'tourism', isHighland };
  }
  return { archetype: 'intercity', isHighland };
}

export interface DiningPresetFitReport {
  grade: 'A' | 'B' | 'C' | 'D';
  score: number;
  riskLevel: 'rendah' | 'sedang' | 'tinggi';
  riskLabel: string;
  tags: string[];
  warnings: string[];
  estProfitPerTrip: number;
  estSpoilagePerTrip: number;
  activeSlotCount: number;
  totalPresetItems: number;
}

/**
 * Strategic Preset-to-Route Fit Analyzer (shared by Restorasi UI & Fleet summary):
 * Scores how well a menu preset matches a specific route's distance, archetype, schedule,
 * and assigned trains' class composition & kitchen facility (M1 vs MP1).
 */
export function evaluateDiningPresetFit(
  state: Pick<GameState, 'dining' | 'stations' | 'trainsets' | 'routes'>,
  itemIds: string[],
  route?: Route | null,
  overrideCarriageSpecIds?: string[]
): DiningPresetFitReport {
  const validItems = itemIds
    .map((id) => DINING_MENU_BY_ID[id])
    .filter((i): i is DiningMenuItemSpec => Boolean(i));

  if (validItems.length === 0) {
    return {
      grade: 'D',
      score: 15,
      riskLevel: 'rendah',
      riskLabel: 'Kosong',
      tags: ['Belum ada menu'],
      warnings: ['Pilih minimal 1 menu untuk disajikan'],
      estProfitPerTrip: 0,
      estSpoilagePerTrip: 0,
      activeSlotCount: 0,
      totalPresetItems: 0,
    };
  }

  // Determine representative consist & facility on this route
  let ecoSeats = 160;
  let execSeats = 100;
  let luxSeats = 0;
  let facilityType: 'none' | 'hybrid_mp1' | 'full_m1' = 'full_m1';
  let capacity = 6;

  if (overrideCarriageSpecIds) {
    facilityType = getTrainDiningFacilityType(overrideCarriageSpecIds);
    capacity = Math.max(4, getTrainDiningCapacity(overrideCarriageSpecIds));
    ecoSeats = 0;
    execSeats = 0;
    luxSeats = 0;
    for (const cid of overrideCarriageSpecIds) {
      const sp = CARRIAGE_CATALOG[cid];
      if (!sp) continue;
      if (sp.role === 'economy') ecoSeats += sp.seats;
      else if (sp.role === 'executive') execSeats += sp.seats;
      else if (sp.role === 'luxury') luxSeats += sp.seats;
    }
  } else if (route) {
    const assignedDining = Object.values(state.trainsets).filter(
      (t) =>
        (t.routeId === route.id || (t.assignedRouteIds?.includes(route.id) ?? false)) &&
        getTrainDiningCapacity(t.carriageSpecIds) > 0
    );
    if (assignedDining.length > 0) {
      ecoSeats = 0;
      execSeats = 0;
      luxSeats = 0;
      let hasM1 = false;
      for (const tr of assignedDining) {
        if (getTrainDiningFacilityType(tr.carriageSpecIds) === 'full_m1') hasM1 = true;
        for (const cid of tr.carriageSpecIds) {
          const sp = CARRIAGE_CATALOG[cid];
          if (!sp) continue;
          if (sp.role === 'economy') ecoSeats += sp.seats / assignedDining.length;
          else if (sp.role === 'executive') execSeats += sp.seats / assignedDining.length;
          else if (sp.role === 'luxury') luxSeats += sp.seats / assignedDining.length;
        }
      }
      facilityType = hasM1 ? 'full_m1' : 'hybrid_mp1';
      capacity = hasM1 ? 6 : 4;
    }
  }

  const effectiveItems = validItems.slice(0, capacity);
  const distKm = route?.totalDistanceKm ?? 175;
  const { archetype, isHighland } = inferCorridorDiningArchetype(state, route);
  const depMin = route?.schedule?.firstDepartureMin;
  const repSimSec = typeof depMin === 'number' ? depMin * 60 + 3600 : 12 * 3600;

  const heavyCount = effectiveItems.filter((i) => i.category === 'heavy').length;
  const highPerishCount = effectiveItems.filter((i) => i.perishability === 'high').length;
  const premItemCount = effectiveItems.filter((i) => i.priceTier === 'premium').length;
  const allBudgetOnly = effectiveItems.every((i) => i.priceTier === 'budget');
  const cats = new Set(effectiveItems.map((i) => i.category));
  const hasCompleteTrio = cats.has('heavy') && cats.has('drink') && cats.has('snack');

  // Simulate representative 1-way trip profit & spoilage at ~80% LF
  const sampleBoarded = {
    economy: Math.round(ecoSeats * 0.8),
    executive: Math.round(execSeats * 0.8),
    luxury: Math.round(luxSeats * 0.8),
  };
  const sim = computeLegDiningSales(
    state,
    {
      carriageSpecIds:
        overrideCarriageSpecIds ??
        (facilityType === 'hybrid_mp1'
          ? ['K3_STD', 'K3_STD', 'MP_DINING_POWER']
          : ['K3_STD', 'K1_EXEC', 'M1_DINING', 'P_POWER']),
      diningMenuItemIds: effectiveItems.map((i) => i.id),
      routeId: null,
    },
    sampleBoarded,
    distKm,
    distKm,
    1,
    { route, simTimeSec: repSimSec }
  );

  // Scoring 0..100
  let score = 68;
  const tags: string[] = [];
  const warnings: string[] = [];

  if (hasCompleteTrio && distKm > 95) {
    score += 12;
    tags.push('Paket Komplit +12%');
  }
  if (distKm <= 95) {
    if (heavyCount === 0) {
      score += 16;
      tags.push('Pas untuk Komuter');
    } else {
      score -= heavyCount * 16;
      warnings.push('Makanan berat rawan basi di rute pendek');
    }
  } else if (distKm > 300) {
    if (heavyCount >= 1) {
      score += 14;
      tags.push('Cocok Jarak Jauh');
    } else {
      score -= 14;
      warnings.push('Rute jauh butuh makanan berat');
    }
  } else if (isHighland || archetype === 'tourism') {
    const hasWarm = effectiveItems.some((i) => i.servingTemp === 'hot');
    if (hasWarm) {
      score += 8;
      tags.push('Cocok Wisata/Dingin');
    }
  }

  if (facilityType === 'hybrid_mp1' && heavyCount >= 2) {
    score -= 10;
    warnings.push('MP1 terbatas untuk ≥2 menu berat');
  } else if (facilityType === 'full_m1' && heavyCount >= 1 && distKm > 95) {
    score += 6;
    tags.push('Optimal Dapur M1');
  }

  const totalSeats = Math.max(1, ecoSeats + execSeats + luxSeats);
  const ecoShare = ecoSeats / totalSeats;
  const premShare = (execSeats + luxSeats) / totalSeats;

  if (ecoShare >= 0.75 && premItemCount >= 2) {
    score -= 16;
    warnings.push('Menu premium rawan tak laku di Ekonomi');
  } else if (premShare >= 0.6 && allBudgetOnly) {
    score -= 14;
    warnings.push('Terlalu ekonomis untuk Eksekutif/Luxury');
  }

  const spoilageRatio =
    sim.grossRevenue > 0 ? sim.spoilageCost / sim.grossRevenue : highPerishCount * 0.15;
  if (spoilageRatio > 0.22 || sim.netProfit < 0) {
    score -= 18;
    warnings.push('Biaya basi terlalu tinggi');
  } else if (spoilageRatio < 0.08) {
    score += 6;
  }

  score = Math.max(10, Math.min(100, Math.round(score)));
  const grade: DiningPresetFitReport['grade'] =
    score >= 82 ? 'A' : score >= 66 ? 'B' : score >= 48 ? 'C' : 'D';

  const riskLevel: DiningPresetFitReport['riskLevel'] =
    spoilageRatio >= 0.18 || (distKm <= 95 && highPerishCount >= 1)
      ? 'tinggi'
      : highPerishCount >= 2 || spoilageRatio >= 0.09
        ? 'sedang'
        : 'rendah';
  const riskLabel =
    riskLevel === 'tinggi'
      ? 'Basi Tinggi'
      : riskLevel === 'sedang'
        ? 'Basi Sedang'
        : 'Basi Rendah';

  return {
    grade,
    score,
    riskLevel,
    riskLabel,
    tags: tags.slice(0, 2),
    warnings: warnings.slice(0, 2),
    estProfitPerTrip: sim.netProfit,
    estSpoilagePerTrip: sim.spoilageCost,
    activeSlotCount: effectiveItems.length,
    totalPresetItems: validItems.length,
  };
}

/**
 * Computes realistic F&B sales & spoilage waste on a leg based on:
 * - Trainset's active dining menu (route-allocated preset or default)
 * - Passenger classes onboard + route distance/duration + time-of-day + corridor archetype + M1/MP1 facility
 * - Perishability & unsold stock spoilage cost (can push netProfit negative on mismatched routes!)
 */
export function computeLegDiningSales(
  state: Pick<GameState, 'dining'> & Partial<Pick<GameState, 'stations' | 'routes' | 'simTimeSec'>>,
  train: Pick<Trainset, 'carriageSpecIds' | 'diningMenuItemIds'> & { routeId?: string | null },
  boarded: { economy: number; executive: number; luxury: number },
  segmentDistanceKm: number,
  routeTotalDistanceKm?: number,
  cycleMultiplier = 1,
  contextOverride?: { route?: Route | null; simTimeSec?: number }
): LegDiningSalesResult {
  const summary = computeTrainDiningSummary(state, train);
  if (!summary.hasDining || summary.items.length === 0) {
    return {
      grossRevenue: 0,
      cogs: 0,
      spoilageCost: 0,
      netProfit: 0,
      unitsSold: 0,
      comfortBonus: 0,
      salesByVendor: {},
      salesByItem: {},
    };
  }

  const resolvedRoute =
    contextOverride?.route !== undefined
      ? contextOverride.route
      : train.routeId
        ? (state.routes?.[train.routeId] ?? null)
        : null;
  const resolvedSimTimeSec =
    contextOverride?.simTimeSec !== undefined ? contextOverride.simTimeSec : state.simTimeSec;

  const effectiveTripKm =
    routeTotalDistanceKm && routeTotalDistanceKm > 0
      ? routeTotalDistanceKm
      : resolvedRoute?.totalDistanceKm ?? segmentDistanceKm;
  const segShare =
    routeTotalDistanceKm && routeTotalDistanceKm > 0
      ? Math.min(1, Math.max(0.015, segmentDistanceKm / Math.max(10, routeTotalDistanceKm)))
      : 1;
  const distFactor = Math.min(1.45, effectiveTripKm / 200 + 0.35);
  const trioMult = summary.hasCompleteTrio ? 1.12 : 1.0;
  const { archetype, isHighland } = inferCorridorDiningArchetype(state, resolvedRoute);
  const totalBoardedPax = boarded.economy + boarded.executive + boarded.luxury;

  // Count how many items share each category to model mild cannibalization when stacking same category
  const catCounts: Record<DiningCategory, number> = { heavy: 0, drink: 0, snack: 0 };
  for (const item of summary.items) {
    catCounts[item.category] += 1;
  }

  let grossRevenue = 0;
  let cogs = 0;
  let spoilageCost = 0;
  let unitsSold = 0;
  const salesByVendor: Record<string, { units: number; revenue: number; profit: number }> = {};
  const salesByItem: Record<string, { units: number; revenue: number; profit: number }> = {};

  for (const item of summary.items) {
    const sameCatCount = Math.max(1, catCounts[item.category]);
    const splitFactor = 1 / Math.pow(sameCatCount, 0.58);
    const ctx = computeDiningItemContextMultipliers(item, {
      tripDistanceKm: effectiveTripKm,
      simTimeSec: resolvedSimTimeSec,
      corridorArchetype: archetype,
      isHighland,
      facilityType: summary.facilityType,
    });

    const weightedPax =
      boarded.economy * item.classAffinity.economy +
      boarded.executive * item.classAffinity.executive * 1.45 +
      boarded.luxury * item.classAffinity.luxury * 2.1;

    const rawUnits =
      weightedPax *
      item.baseAttachRate *
      distFactor *
      trioMult *
      splitFactor *
      ctx.totalContextMult *
      segShare *
      cycleMultiplier;
    const units = Math.max(0, Math.round(rawUnits));

    // Baseline pre-loaded stock target per leg (reflects kitchen commitment even if demand turns out low!)
    const baseStockCommitment =
      Math.max(8, totalBoardedPax) *
      item.baseAttachRate *
      splitFactor *
      (item.category === 'heavy' ? 1.05 : 0.92) *
      segShare *
      cycleMultiplier;
    const stockedUnits = Math.max(units, Math.round(baseStockCommitment));
    const unsoldUnits = Math.max(0, stockedUnits - units);
    const itemSpoilage = Math.round(
      unsoldUnits * item.unitCost * SPOILAGE_COST_RATE[item.perishability]
    );

    const itemRev = units * item.sellPrice;
    const itemCost = units * item.unitCost;
    const itemProfit = itemRev - itemCost - itemSpoilage;

    grossRevenue += itemRev;
    cogs += itemCost;
    spoilageCost += itemSpoilage;
    unitsSold += units;

    if (units > 0 || itemSpoilage > 0) {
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
  }

  return {
    grossRevenue,
    cogs,
    spoilageCost,
    netProfit: grossRevenue - cogs - spoilageCost,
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
