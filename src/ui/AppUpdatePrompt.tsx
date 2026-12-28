import { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Smartphone, X } from 'lucide-react';
import { saveGameState } from '../sim/storage';
import { useGameStore } from '../store/useGameStore';
import {
  APP_VERSION,
  checkNativeApkUpdate,
  isNativeApp,
  type NativeUpdateInfo,
} from '../utils/nativePlatform';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALL_DISMISSED_KEY = 'sepur_pwa_install_dismissed_v1';

export function AppUpdatePrompt() {
  const [pwaNeedRefresh, setPwaNeedRefresh] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [nativeUpdate, setNativeUpdate] = useState<NativeUpdateInfo | null>(null);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    // Native Capacitor Android: check GitHub Releases for newer APK version
    if (isNativeApp()) {
      let active = true;
      void checkNativeApkUpdate().then((info) => {
        if (active && info) setNativeUpdate(info);
      });
      return () => {
        active = false;
      };
    }

    // Web / PWA: register Service Worker and listen for new versions + install prompt
    let cancelled = false;
    let periodicTimer: number | null = null;
    let swReg: ServiceWorkerRegistration | null = null;

    const onVisibilityFocus = () => {
      if (!document.hidden) {
        void swReg?.update().catch(() => undefined);
      }
    };

    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (!cancelled) setPwaNeedRefresh(true);
          },
          onRegisteredSW(_url, registration) {
            if (!registration || cancelled) return;
            swReg = registration;
            // Periodically check for updates every 30 minutes
            periodicTimer = window.setInterval(() => {
              void registration.update().catch(() => undefined);
            }, 30 * 60 * 1000);
          },
        });
        updateSwRef.current = updateSW;
      })
      .catch(() => undefined);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    document.addEventListener('visibilitychange', onVisibilityFocus);

    return () => {
      cancelled = true;
      if (periodicTimer !== null) window.clearInterval(periodicTimer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      document.removeEventListener('visibilitychange', onVisibilityFocus);
    };
  }, []);

  const handleApplyPwaUpdate = async () => {
    setUpdating(true);
    const cur = useGameStore.getState().game;
    if (cur && cur.initialized) {
      await saveGameState(cur, true);
    }
    if (updateSwRef.current) {
      await updateSwRef.current(true);
    } else {
      window.location.reload();
    }
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleDismissInstall = () => {
    setInstallDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

  // Priority 1: PWA new version ready to apply
  if (pwaNeedRefresh) {
    return (
      <div className="app-update-banner is-update" role="status" aria-live="polite">
        <div className="app-update-banner-text">
          <RefreshCw size={15} className={updating ? 'spin-icon' : ''} />
          <div>
            <strong>Pembaruan Tersedia!</strong>
            <span>Data simpanan aman. Muat ulang untuk versi terbaru.</span>
          </div>
        </div>
        <div className="app-update-banner-actions">
          <button
            type="button"
            className="game-btn primary"
            style={{ padding: '5px 10px', fontSize: 10.5 }}
            disabled={updating}
            onClick={() => void handleApplyPwaUpdate()}
          >
            {updating ? 'Memperbarui...' : 'Perbarui'}
          </button>
          <button
            type="button"
            className="app-update-close"
            aria-label="Tutup"
            onClick={() => setPwaNeedRefresh(false)}
          >
            <X size={13} />
          </button>
        </div>
      </div>
    );
  }

  // Priority 2: Native Android APK newer GitHub Release available
  if (nativeUpdate) {
    return (
      <div className="app-update-banner is-update" role="status" aria-live="polite">
        <div className="app-update-banner-text">
          <Download size={15} />
          <div>
            <strong>Versi v{nativeUpdate.latestVersion} Tersedia!</strong>
            <span>Saat ini v{APP_VERSION} · Unduh APK terbaru dari GitHub Releases.</span>
          </div>
        </div>
        <div className="app-update-banner-actions">
          <a
            href={nativeUpdate.apkUrl ?? nativeUpdate.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="game-btn primary"
            style={{ padding: '5px 10px', fontSize: 10.5, textDecoration: 'none' }}
          >
            Unduh APK
          </a>
          <button
            type="button"
            className="app-update-close"
            aria-label="Tutup"
            onClick={() => setNativeUpdate(null)}
          >
            <X size={13} />
          </button>
        </div>
      </div>
    );
  }

  // Priority 3: Installable PWA prompt on Desktop/Android browser
  if (installPrompt && !installDismissed) {
    return (
      <div className="app-update-banner is-install" role="region" aria-label="Pasang Aplikasi">
        <div className="app-update-banner-text">
          <Smartphone size={15} />
          <div>
            <strong>Pasang Indonesia Railway Manager</strong>
            <span>Main layar penuh &amp; offline langsung dari beranda perangkat.</span>
          </div>
        </div>
        <div className="app-update-banner-actions">
          <button
            type="button"
            className="game-btn primary"
            style={{ padding: '5px 10px', fontSize: 10.5 }}
            onClick={() => void handleInstallPwa()}
          >
            Pasang
          </button>
          <button
            type="button"
            className="app-update-close"
            aria-label="Nanti saja"
            onClick={handleDismissInstall}
          >
            <X size={13} />
          </button>
        </div>
      </div>
    );
  }

  return null;
}
