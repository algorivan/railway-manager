import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import {
  SAVE_SLOT_IDS,
  extractSaveSlotMeta,
  listAllSaveSlots,
  loadGameFromSlot,
  saveGameToSlot,
  type SaveSlotMeta,
} from './storage';
import type { GameState, SaveSlotId } from './types';

export interface CloudUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providerId: string;
}

export interface CloudSlotSummary {
  slotId: SaveSlotId;
  meta: SaveSlotMeta;
  updatedAtMs: number;
  schemaVersion: number;
}

export interface CloudSyncReport {
  uploaded: SaveSlotId[];
  downloaded: SaveSlotId[];
  unchanged: SaveSlotId[];
  cloudSlots: Partial<Record<SaveSlotId, CloudSlotSummary>>;
}

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCcDuo4tzpdHDVXJbow27-rClJ2ZuTy1wA',
  authDomain: 'sepursim.firebaseapp.com',
  projectId: 'sepursim',
  storageBucket: 'sepursim.firebasestorage.app',
  messagingSenderId: '726842061281',
  appId: '1:726842061281:web:ff276e6f9acb7a0aeee2a0',
  measurementId: 'G-0Q5Z82C3WQ',
};

function readEnv(key: string): string | undefined {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const val = env?.[key]?.trim();
    if (val && !val.startsWith('Ganti_Dengan_')) return val;
  } catch {
    // ignore in non-Vite environments
  }
  return undefined;
}

export function getFirebaseConfig() {
  return {
    apiKey: readEnv('VITE_FIREBASE_API_KEY') ?? DEFAULT_FIREBASE_CONFIG.apiKey,
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN') ?? DEFAULT_FIREBASE_CONFIG.authDomain,
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID') ?? DEFAULT_FIREBASE_CONFIG.projectId,
    storageBucket:
      readEnv('VITE_FIREBASE_STORAGE_BUCKET') ?? DEFAULT_FIREBASE_CONFIG.storageBucket,
    messagingSenderId:
      readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') ?? DEFAULT_FIREBASE_CONFIG.messagingSenderId,
    appId: readEnv('VITE_FIREBASE_APP_ID') ?? DEFAULT_FIREBASE_CONFIG.appId,
    measurementId:
      readEnv('VITE_FIREBASE_MEASUREMENT_ID') ?? DEFAULT_FIREBASE_CONFIG.measurementId,
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  if (!isBrowserRuntime()) return null;
  try {
    if (!cachedApp) {
      cachedApp = getApps().length > 0 ? getApp() : initializeApp(getFirebaseConfig());
    }
    if (!cachedAuth) cachedAuth = getAuth(cachedApp);
    if (!cachedDb) cachedDb = getFirestore(cachedApp);
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  } catch {
    return null;
  }
}

export function toCloudUserProfile(user: User | null): CloudUserProfile | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email?.split('@')[0] || 'Masinis',
    photoURL: user.photoURL,
    providerId: user.providerData[0]?.providerId ?? 'password',
  };
}

/**
 * Serializes GameState safely under Firestore's 1 MB document size limit by trimming
 * bulky ephemeral logs only when necessary, while preserving 100% of core progress.
 */
export function serializeStateForCloud(state: GameState, maxBytes = 860_000): string {
  const full = JSON.stringify(state);
  if (full.length <= maxBytes) return full;

  const trimmed: GameState = {
    ...state,
    newsLog: (state.newsLog ?? []).slice(0, 35),
    reputationLog: (state.reputationLog ?? []).slice(0, 25),
    accidentIncidents: (state.accidentIncidents ?? []).slice(0, 10),
    finance: {
      ...state.finance,
      intradayHistory: (state.finance.intradayHistory ?? []).slice(-24),
      dailyHistory: (state.finance.dailyHistory ?? []).slice(-60),
    },
  };
  const compact = JSON.stringify(trimmed);
  if (compact.length <= maxBytes) return compact;

  const minimal: GameState = {
    ...trimmed,
    newsLog: (trimmed.newsLog ?? []).slice(0, 12),
    reputationLog: [],
    finance: {
      ...trimmed.finance,
      intradayHistory: [],
      dailyHistory: (trimmed.finance.dailyHistory ?? []).slice(-30),
    },
  };
  return JSON.stringify(minimal);
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code ?? '')
      : '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Email atau kata sandi tidak cocok.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Email ini sudah terdaftar. Silakan masuk dengan kata sandi Anda.';
  }
  if (code === 'auth/weak-password') {
    return 'Kata sandi minimal 6 karakter.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format alamat email tidak valid.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Jendela login Google ditutup sebelum selesai.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir browser. Izinkan popup atau gunakan login Email.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain ini belum terdaftar di Firebase Authorized Domains.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet terputus. Periksa jaringan lalu coba lagi.';
  }
  if (code === 'permission-denied') {
    return 'Akses Firestore ditolak. Pastikan Security Rules sudah dipublikasikan.';
  }
  return err instanceof Error ? err.message : 'Gagal terhubung ke layanan akun cloud.';
}

export function subscribeCloudAuth(
  onUserChange: (user: CloudUserProfile | null) => void
): () => void {
  const svc = getFirebaseServices();
  if (!svc) {
    onUserChange(null);
    return () => undefined;
  }
  return onAuthStateChanged(svc.auth, (u) => {
    onUserChange(toCloudUserProfile(u));
  });
}

export async function signInCloudWithGoogle(): Promise<CloudUserProfile> {
  const svc = getFirebaseServices();
  if (!svc) throw new Error('Firebase hanya tersedia di lingkungan browser.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(svc.auth, provider);
  const profile = toCloudUserProfile(cred.user);
  if (!profile) throw new Error('Gagal membaca profil akun Google.');
  return profile;
}

export async function signInCloudWithEmail(
  email: string,
  password: string
): Promise<CloudUserProfile> {
  const svc = getFirebaseServices();
  if (!svc) throw new Error('Firebase hanya tersedia di lingkungan browser.');
  const cred = await signInWithEmailAndPassword(svc.auth, email.trim(), password);
  const profile = toCloudUserProfile(cred.user);
  if (!profile) throw new Error('Gagal membaca profil akun.');
  return profile;
}

export async function registerCloudWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<CloudUserProfile> {
  const svc = getFirebaseServices();
  if (!svc) throw new Error('Firebase hanya tersedia di lingkungan browser.');
  const cred = await createUserWithEmailAndPassword(svc.auth, email.trim(), password);
  const cleanName = displayName?.trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
  }
  const profile = toCloudUserProfile(cred.user);
  if (!profile) throw new Error('Gagal membuat akun baru.');
  return cleanName ? { ...profile, displayName: cleanName } : profile;
}

export async function signOutCloud(): Promise<void> {
  const svc = getFirebaseServices();
  if (!svc) return;
  await signOut(svc.auth);
}

function slotDocRef(db: Firestore, uid: string, slotId: SaveSlotId) {
  return doc(db, 'users', uid, 'saves', slotId);
}

export async function uploadSaveSlotToCloud(
  uid: string,
  slotId: SaveSlotId,
  state: GameState,
  metaOverride?: SaveSlotMeta
): Promise<CloudSlotSummary> {
  const svc = getFirebaseServices();
  if (!svc) throw new Error('Layanan cloud belum siap.');
  const updatedAtMs = state.lastSavedRealMs || Date.now();
  const meta = metaOverride ?? extractSaveSlotMeta(slotId, { ...state, lastSavedRealMs: updatedAtMs });
  const stateJson = serializeStateForCloud({ ...state, lastSavedRealMs: updatedAtMs });
  const payload = {
    slotId,
    meta,
    stateJson,
    schemaVersion: state.version ?? 2,
    updatedAtMs,
  };
  await setDoc(slotDocRef(svc.db, uid, slotId), payload);
  return {
    slotId,
    meta,
    updatedAtMs,
    schemaVersion: payload.schemaVersion,
  };
}

export async function listCloudSaveSlots(
  uid: string
): Promise<Partial<Record<SaveSlotId, CloudSlotSummary>>> {
  const svc = getFirebaseServices();
  if (!svc) return {};
  const snap = await getDocs(collection(svc.db, 'users', uid, 'saves'));
  const result: Partial<Record<SaveSlotId, CloudSlotSummary>> = {};
  snap.forEach((docSnap) => {
    const data = docSnap.data() as Partial<{
      slotId: SaveSlotId;
      meta: SaveSlotMeta;
      updatedAtMs: number;
      schemaVersion: number;
    }>;
    const sid = (data.slotId ?? docSnap.id) as SaveSlotId;
    if (!SAVE_SLOT_IDS.includes(sid) || !data.meta) return;
    result[sid] = {
      slotId: sid,
      meta: data.meta,
      updatedAtMs: typeof data.updatedAtMs === 'number' ? data.updatedAtMs : data.meta.savedAtMs,
      schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : 2,
    };
  });
  return result;
}

export async function downloadSaveSlotFromCloud(
  uid: string,
  slotId: SaveSlotId
): Promise<{ state: GameState; summary: CloudSlotSummary } | null> {
  const svc = getFirebaseServices();
  if (!svc) return null;
  const snap = await getDoc(slotDocRef(svc.db, uid, slotId));
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<{
    slotId: SaveSlotId;
    meta: SaveSlotMeta;
    stateJson: string;
    updatedAtMs: number;
    schemaVersion: number;
  }>;
  if (!data.stateJson) return null;
  const parsed = JSON.parse(data.stateJson) as GameState;
  if (!parsed || !parsed.initialized) return null;
  const updatedAtMs =
    typeof data.updatedAtMs === 'number'
      ? data.updatedAtMs
      : parsed.lastSavedRealMs || Date.now();
  const meta = data.meta ?? extractSaveSlotMeta(slotId, parsed);
  return {
    state: { ...parsed, lastSavedRealMs: updatedAtMs },
    summary: {
      slotId,
      meta,
      updatedAtMs,
      schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : 2,
    },
  };
}

export async function deleteCloudSaveSlot(uid: string, slotId: SaveSlotId): Promise<void> {
  const svc = getFirebaseServices();
  if (!svc) return;
  await deleteDoc(slotDocRef(svc.db, uid, slotId));
}

export type SlotSyncDecision = 'upload_local' | 'download_cloud' | 'in_sync' | 'empty';

/**
 * Pure comparison helper for Local-First + Cloud Sync conflict resolution.
 * Uses a 3-second tolerance window to avoid redundant ping-pong syncs.
 */
export function decideSlotSyncAction(
  localSavedAtMs: number | null | undefined,
  cloudUpdatedAtMs: number | null | undefined,
  toleranceMs = 3000
): SlotSyncDecision {
  const hasLocal = typeof localSavedAtMs === 'number' && localSavedAtMs > 0;
  const hasCloud = typeof cloudUpdatedAtMs === 'number' && cloudUpdatedAtMs > 0;
  if (!hasLocal && !hasCloud) return 'empty';
  if (hasLocal && !hasCloud) return 'upload_local';
  if (!hasLocal && hasCloud) return 'download_cloud';
  const diff = (localSavedAtMs as number) - (cloudUpdatedAtMs as number);
  if (Math.abs(diff) <= toleranceMs) return 'in_sync';
  return diff > 0 ? 'upload_local' : 'download_cloud';
}

export async function syncAllLocalAndCloudSlots(uid: string): Promise<CloudSyncReport> {
  const [localSlots, cloudSlots] = await Promise.all([
    listAllSaveSlots(),
    listCloudSaveSlots(uid),
  ]);

  const uploaded: SaveSlotId[] = [];
  const downloaded: SaveSlotId[] = [];
  const unchanged: SaveSlotId[] = [];
  const nextCloudSlots: Partial<Record<SaveSlotId, CloudSlotSummary>> = { ...cloudSlots };

  for (const sid of SAVE_SLOT_IDS) {
    const localMeta = localSlots[sid];
    const cloudMeta = cloudSlots[sid];
    const decision = decideSlotSyncAction(localMeta?.savedAtMs, cloudMeta?.updatedAtMs);

    if (decision === 'empty' || decision === 'in_sync') {
      unchanged.push(sid);
      continue;
    }

    if (decision === 'upload_local') {
      const localState = await loadGameFromSlot(sid);
      if (localState && localState.initialized) {
        const uploadedSummary = await uploadSaveSlotToCloud(
          uid,
          sid,
          localState,
          localMeta ?? undefined
        );
        nextCloudSlots[sid] = uploadedSummary;
        uploaded.push(sid);
      } else {
        unchanged.push(sid);
      }
      continue;
    }

    if (decision === 'download_cloud') {
      const pulled = await downloadSaveSlotFromCloud(uid, sid);
      if (pulled) {
        await saveGameToSlot(sid, pulled.state, true);
        nextCloudSlots[sid] = pulled.summary;
        downloaded.push(sid);
      } else {
        unchanged.push(sid);
      }
    }
  }

  return {
    uploaded,
    downloaded,
    unchanged,
    cloudSlots: nextCloudSlots,
  };
}
