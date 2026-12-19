import { compactGameState, expandGameState } from './stateCompact';
import type { GameMode, GameState, SaveSlotId } from './types';

const DB_NAME = 'sepur_simulator_db';
const STORE_NAME = 'saves';
const LEGACY_SAVE_KEY = 'primary_save_v1';
const LEGACY_LS_KEY = 'sepur_simulator_save_v1';
const ACTIVE_SLOT_LS_KEY = 'sepur_simulator_active_slot_v2';
const SLOT_META_LS_KEY = 'sepur_simulator_slot_meta_v2';

// Fallback memory store when running in environments without localStorage/indexedDB (e.g. Node unit tests)
const memoryFallback = new Map<string, string>();

function lsGet(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
  } catch {
    // ignore
  }
  return memoryFallback.get(key) ?? null;
}

function lsSet(key: string, val: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val);
      return;
    }
  } catch {
    // ignore
  }
  memoryFallback.set(key, val);
}

function lsRemove(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
      return;
    }
  } catch {
    // ignore
  }
  memoryFallback.delete(key);
}

export const SAVE_SLOT_IDS: SaveSlotId[] = ['slot_1', 'slot_2', 'slot_3', 'slot_4'];

export interface SaveSlotMeta {
  slotId: SaveSlotId;
  companyName: string;
  companyCode: string;
  accentColor: string;
  gameMode: GameMode;
  startingHub: 'west' | 'east';
  day: number;
  cash: number;
  reputation: number;
  fleetCount: number;
  routeCount: number;
  researchUnlockedCount: number;
  expansionsUnlockedCount: number;
  savedAtMs: number;
}

function slotDbKey(slotId: SaveSlotId): string {
  return `save_slot_v2_${slotId}`;
}

function slotLsKey(slotId: SaveSlotId): string {
  return `sepur_simulator_${slotId}_v2`;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(db);
    };
    const timer = setTimeout(() => done(null), 1500);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
}

export function extractSaveSlotMeta(slotId: SaveSlotId, state: GameState): SaveSlotMeta {
  const day = Math.floor(Math.max(0, state.simTimeSec) / 86400) + 1;
  return {
    slotId,
    companyName: state.company.name,
    companyCode: state.company.code,
    accentColor: state.company.accentColor,
    gameMode: state.company.gameMode ?? 'career',
    startingHub: state.company.startingHub,
    day,
    cash: state.cash,
    reputation: state.reputation,
    fleetCount: Object.keys(state.trainsets ?? {}).length,
    routeCount: Object.keys(state.routes ?? {}).length,
    researchUnlockedCount: state.research?.unlockedNodeIds?.length ?? 1,
    expansionsUnlockedCount: state.research?.unlockedExpansions?.length ?? 1,
    savedAtMs: state.lastSavedRealMs || Date.now(),
  };
}

function readSlotMetaCache(): Partial<Record<SaveSlotId, SaveSlotMeta>> {
  try {
    const raw = lsGet(SLOT_META_LS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<SaveSlotId, SaveSlotMeta>>;
  } catch {
    return {};
  }
}

function writeSlotMetaCache(map: Partial<Record<SaveSlotId, SaveSlotMeta>>): void {
  lsSet(SLOT_META_LS_KEY, JSON.stringify(map));
}

export function getActiveSaveSlotId(): SaveSlotId {
  const raw = lsGet(ACTIVE_SLOT_LS_KEY);
  if (raw && SAVE_SLOT_IDS.includes(raw as SaveSlotId)) {
    return raw as SaveSlotId;
  }
  return 'slot_1';
}

export function setActiveSaveSlotId(slotId: SaveSlotId): void {
  lsSet(ACTIVE_SLOT_LS_KEY, slotId);
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, payload: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveGameToSlot(
  slotId: SaveSlotId,
  state: GameState,
  writeSyncFallback = true
): Promise<SaveSlotMeta> {
  const stamped: GameState = { ...state, lastSavedRealMs: Date.now() };
  // Losslessly strip static station/segment definitions (~260 KB saved per slot!)
  const payload = JSON.stringify(compactGameState(stamped));
  const meta = extractSaveSlotMeta(slotId, stamped);

  // Skip synchronous localStorage write when IndexedDB is available and payload is large to prevent UI stalls
  const hasIdb = typeof indexedDB !== 'undefined';
  if (writeSyncFallback && (!hasIdb || payload.length <= 450_000)) {
    lsSet(slotLsKey(slotId), payload);
  }
  const cache = readSlotMetaCache();
  cache[slotId] = meta;
  writeSlotMetaCache(cache);
  setActiveSaveSlotId(slotId);

  await idbPut(slotDbKey(slotId), payload);
  return meta;
}

export async function loadGameFromSlot(slotId: SaveSlotId): Promise<GameState | null> {
  let dbState: GameState | null = null;
  const rawDb = await idbGet(slotDbKey(slotId));
  if (rawDb) {
    try {
      dbState = expandGameState(JSON.parse(rawDb));
    } catch {
      dbState = null;
    }
  }

  let lsState: GameState | null = null;
  try {
    const rawLs = lsGet(slotLsKey(slotId));
    if (rawLs) lsState = expandGameState(JSON.parse(rawLs));
  } catch {
    lsState = null;
  }

  // Prefer whichever snapshot is newer (protects sync localStorage flush on desktop window close)
  if (dbState && lsState) {
    return (lsState.lastSavedRealMs ?? 0) > (dbState.lastSavedRealMs ?? 0) ? lsState : dbState;
  }
  return dbState ?? lsState;
}

export async function deleteSaveSlot(slotId: SaveSlotId): Promise<void> {
  lsRemove(slotLsKey(slotId));
  const cache = readSlotMetaCache();
  delete cache[slotId];
  writeSlotMetaCache(cache);
  await idbDelete(slotDbKey(slotId));
}

/**
 * Migrates any pre-v2 single save into `slot_1` once so returning players keep their progress,
 * then returns metadata for all 4 slots.
 */
export async function listAllSaveSlots(): Promise<Record<SaveSlotId, SaveSlotMeta | null>> {
  // Check legacy migration into slot_1 if slot_1 is empty
  const slot1Existing = await loadGameFromSlot('slot_1');
  if (!slot1Existing) {
    let legacyRaw = await idbGet(LEGACY_SAVE_KEY);
    if (!legacyRaw) {
      try {
        legacyRaw = localStorage.getItem(LEGACY_LS_KEY);
      } catch {
        legacyRaw = null;
      }
    }
    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw) as GameState;
        if (parsed && parsed.initialized) {
          await saveGameToSlot('slot_1', parsed, true);
        }
      } catch {
        // ignore corrupt legacy
      }
    }
  }

  const cache = readSlotMetaCache();
  const result: Record<SaveSlotId, SaveSlotMeta | null> = {
    slot_1: null,
    slot_2: null,
    slot_3: null,
    slot_4: null,
  };

  for (const sid of SAVE_SLOT_IDS) {
    if (cache[sid]) {
      result[sid] = cache[sid]!;
    } else {
      const loaded = await loadGameFromSlot(sid);
      if (loaded && loaded.initialized) {
        const meta = extractSaveSlotMeta(sid, loaded);
        result[sid] = meta;
        cache[sid] = meta;
      }
    }
  }
  writeSlotMetaCache(cache);
  return result;
}

// Backwards-compatible helpers targeting the currently active slot
export async function saveGameState(state: GameState, writeSyncFallback = true): Promise<void> {
  await saveGameToSlot(getActiveSaveSlotId(), state, writeSyncFallback);
}

export async function loadGameState(): Promise<GameState | null> {
  await listAllSaveSlots();
  return loadGameFromSlot(getActiveSaveSlotId());
}

export async function clearGameState(): Promise<void> {
  const sid = getActiveSaveSlotId();
  await deleteSaveSlot(sid);
  try {
    localStorage.removeItem(LEGACY_LS_KEY);
  } catch {
    // ignore
  }
  await idbDelete(LEGACY_SAVE_KEY);
}
