import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Loader2, TrainFront, X } from 'lucide-react';
import { useGameStore, type ToastTone } from '../store/useGameStore';

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') return <CheckCircle2 size={17} />;
  if (tone === 'warning') return <AlertTriangle size={17} />;
  if (tone === 'danger') return <AlertOctagon size={17} />;
  return <Info size={17} />;
}

/**
 * Full-screen KAI Boarding-Pass style initial boot loading screen
 */
export function BootLoadingScreen({
  label = 'Memuat Jaringan Rel Pulau Jawa...',
}: {
  label?: string;
}) {
  return (
    <div className="onboarding-backdrop" role="status" aria-live="polite">
      <div className="boot-loading-card">
        <div className="boot-loading-banner">
          <span>SEPUR SIMULATOR · KAI EDITION</span>
          <TrainFront size={17} />
        </div>
        <div className="boot-loading-body">
          <div className="boot-loading-spinner">
            <Loader2 size={24} className="spin-icon" />
          </div>
          <strong className="boot-loading-title">{label}</strong>
          <div className="boot-loading-track" aria-hidden="true">
            <span className="boot-loading-bar" />
          </div>
          <small className="boot-loading-sub">Menyiapkan stasiun, armada, dan GAPEKA 24 jam</small>
        </div>
      </div>
    </div>
  );
}

/**
 * Global Action Loading Pill + Stacked Pop-up Toast Notifications after triggers
 */
export function NotificationOverlay() {
  const actionLoading = useGameStore((s) => s.actionLoading);
  const toasts = useGameStore((s) => s.toasts);
  const dismissToast = useGameStore((s) => s.dismissToast);

  return (
    <>
      {actionLoading && (
        <div
          className="action-loading-pill"
          role="status"
          aria-live="polite"
          aria-label={actionLoading.label}
        >
          <Loader2 size={14} className="spin-icon" />
          <span>{actionLoading.label}</span>
        </div>
      )}

      {toasts.length > 0 && (
        <div
          className="toast-popup-stack"
          role="region"
          aria-label="Notifikasi Permainan"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div key={t.id} className={`toast-popup-card tone-${t.tone}`}>
              <span className={`toast-popup-icon tone-${t.tone}`} aria-hidden="true">
                <ToastIcon tone={t.tone} />
              </span>
              <div className="toast-popup-copy">
                <strong>{t.title}</strong>
                {t.message && <p>{t.message}</p>}
              </div>
              <button
                type="button"
                className="toast-popup-close"
                aria-label="Tutup notifikasi"
                onClick={() => dismissToast(t.id)}
              >
                <X size={13} />
              </button>
              <span
                className={`toast-popup-progress tone-${t.tone}`}
                style={{ animationDuration: `${t.durationMs}ms` }}
                aria-hidden="true"
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
