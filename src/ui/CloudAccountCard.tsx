import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { useGameStore } from '../store/useGameStore';

export function CloudAccountCard({
  compact = false,
  minimal = false,
}: {
  compact?: boolean;
  minimal?: boolean;
}) {
  const cloudUser = useGameStore((s) => s.cloudUser);
  const cloudSyncStatus = useGameStore((s) => s.cloudSyncStatus);
  const cloudError = useGameStore((s) => s.cloudError);
  const lastCloudSyncMs = useGameStore((s) => s.lastCloudSyncMs);
  const loginWithGoogle = useGameStore((s) => s.loginWithGoogle);
  const loginWithEmail = useGameStore((s) => s.loginWithEmail);
  const registerWithEmail = useGameStore((s) => s.registerWithEmail);
  const logoutCloud = useGameStore((s) => s.logoutCloud);
  const syncCloudNow = useGameStore((s) => s.syncCloudNow);
  const clearCloudError = useGameStore((s) => s.clearCloudError);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  const busy = cloudSyncStatus === 'syncing';

  const handleSubmitEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) return;
    sfx.click();
    const ok =
      authMode === 'login'
        ? await loginWithEmail(email, password)
        : await registerWithEmail(email, password, displayName);
    if (ok) {
      setShowEmailForm(false);
      setPassword('');
    }
  };

  if (cloudUser) {
    const initials = (cloudUser.displayName ?? cloudUser.email ?? 'SS')
      .slice(0, 2)
      .toUpperCase();
    const syncTimeLabel = lastCloudSyncMs
      ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(
          new Date(lastCloudSyncMs)
        )
      : null;

    return (
      <div
        className={`cloud-account-card is-signed-in${compact || minimal ? ' is-compact' : ''}${minimal ? ' is-minimal' : ''}`}
      >
        <div className="cloud-account-row">
          <div className="cloud-account-identity">
            <div className="cloud-avatar-sq mono">
              {cloudUser.photoURL ? (
                <img src={cloudUser.photoURL} alt={cloudUser.displayName ?? 'Akun'} />
              ) : (
                initials
              )}
            </div>
            <div className="cloud-account-text">
              <div className="cloud-account-name-row">
                <strong>{cloudUser.displayName ?? 'Akun'}</strong>
                {!minimal && (
                  <span className={`cloud-sync-pill is-${cloudSyncStatus}`}>
                    {busy ? (
                      <>
                        <Loader2 size={10} className="spin-icon" /> Menyinkronkan
                      </>
                    ) : cloudSyncStatus === 'error' ? (
                      <>
                        <CloudOff size={10} /> Gangguan
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={10} /> Cloud Aktif{syncTimeLabel ? ` · ${syncTimeLabel}` : ''}
                      </>
                    )}
                  </span>
                )}
              </div>
              {!minimal && cloudUser.email && (
                <span className="cloud-account-email mono">{cloudUser.email}</span>
              )}
            </div>
          </div>

          <div className="cloud-account-actions">
            <button
              type="button"
              className="game-btn primary"
              style={{ padding: '5px 9px', fontSize: 10.5 }}
              disabled={busy}
              onClick={() => {
                sfx.click();
                void syncCloudNow(false);
              }}
            >
              <RefreshCw size={11} className={busy ? 'spin-icon' : undefined} />{' '}
              {minimal ? 'Sinkron' : 'Sinkronkan'}
            </button>
            <button
              type="button"
              className="game-btn"
              style={{ padding: '5px 8px', fontSize: 10.5 }}
              disabled={busy}
              onClick={() => {
                sfx.click();
                void logoutCloud();
              }}
            >
              <LogOut size={11} /> Keluar
            </button>
          </div>
        </div>
        {cloudError && <div className="cloud-error-banner">{cloudError}</div>}
      </div>
    );
  }

  return (
    <div className={`cloud-account-card${compact || minimal ? ' is-compact' : ''}${minimal ? ' is-minimal' : ''}`}>
      <div className="cloud-account-row">
        <div className="cloud-account-identity">
          <div className="cloud-avatar-sq is-guest">
            <Cloud size={15} />
          </div>
          <div className="cloud-account-text">
            <div className="cloud-account-name-row">
              <strong>{minimal ? 'Cloud Save' : 'Cloud Save Lintas Perangkat'}</strong>
              {!minimal && <span className="cloud-sync-pill is-idle">Lokal</span>}
            </div>
          </div>
        </div>

        <div className="cloud-account-actions">
          <button
            type="button"
            className="game-btn primary"
            style={{ padding: '6px 10px', fontSize: 10.5 }}
            disabled={busy}
            onClick={() => {
              sfx.click();
              clearCloudError();
              void loginWithGoogle();
            }}
          >
            {busy ? <Loader2 size={11} className="spin-icon" /> : <LogIn size={11} />} Google
          </button>
          <button
            type="button"
            className="game-btn"
            style={{ padding: '6px 10px', fontSize: 10.5 }}
            disabled={busy}
            onClick={() => {
              sfx.click();
              clearCloudError();
              setShowEmailForm((v) => !v);
            }}
          >
            <Mail size={11} /> Email
          </button>
        </div>
      </div>

      {showEmailForm && (
        <form className="cloud-auth-form" onSubmit={(e) => void handleSubmitEmail(e)}>
          <div className="cloud-auth-mode-tabs">
            <button
              type="button"
              className={`cloud-mode-tab${authMode === 'login' ? ' active' : ''}`}
              onClick={() => {
                setAuthMode('login');
                clearCloudError();
              }}
            >
              <LogIn size={11} /> Masuk
            </button>
            <button
              type="button"
              className={`cloud-mode-tab${authMode === 'register' ? ' active' : ''}`}
              onClick={() => {
                setAuthMode('register');
                clearCloudError();
              }}
            >
              <UserPlus size={11} /> Daftar Baru
            </button>
          </div>

          <div className="cloud-auth-fields">
            {authMode === 'register' && (
              <input
                type="text"
                className="game-input"
                placeholder="Nama Masinis / Panggilan"
                value={displayName}
                maxLength={32}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            )}
            <input
              type="email"
              className="game-input"
              placeholder="Alamat Email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              type="password"
              className="game-input"
              placeholder="Kata Sandi (min. 6 karakter)"
              required
              minLength={6}
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="cloud-auth-submit-row">
            <button
              type="button"
              className="game-btn"
              style={{ padding: '6px 10px', fontSize: 10.5 }}
              onClick={() => setShowEmailForm(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="game-btn primary"
              style={{ padding: '6px 12px', fontSize: 10.5 }}
              disabled={busy || !email.trim() || password.length < 6}
            >
              {busy ? (
                <Loader2 size={11} className="spin-icon" />
              ) : authMode === 'login' ? (
                <LogIn size={11} />
              ) : (
                <UserPlus size={11} />
              )}
              {authMode === 'login' ? 'Masuk & Sinkron' : 'Daftar & Sinkron'}
            </button>
          </div>
        </form>
      )}

      {cloudError && <div className="cloud-error-banner">{cloudError}</div>}
    </div>
  );
}
