import { Bell, BookOpen, Fuel, Menu, Moon, Pause, Save, Settings, Smartphone, Star, Sun, Sunrise, Volume2, VolumeX, Wallet, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatSimClock } from '../sim/engine';
import { getSocialSummary } from '../sim/netizenEngine';
import { useGameStore } from '../store/useGameStore';
import { isDepotFuelLow } from '../sim/fuelAlert';
import { SpeedControl } from './campaign/SpeedControl';
import { formatRupiahCompact } from './format';

/** Secondary actions of the top bar, gathered in one popover on phones */
function TopBarMenu({ muted }: { muted: boolean }) {
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    // Capture: the map and the 3D view below stop some of these events
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const openPanel = (panel: 'guidebook' | 'saves' | 'options') => {
    setOpen(false);
    setActivePanel(panel);
  };

  return (
    <div className="topbar-menu" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className={`topbar-icon-btn ${open ? 'active' : ''}`}
        aria-label="Menu lainnya"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Menu size={18} />
      </button>
      {open && (
        <div className="topbar-menu-list" role="group" aria-label="Menu lainnya">
          <button type="button" className="topbar-menu-item" onClick={() => openPanel('saves')}>
            <Save size={17} /> Simpan dan Muat
          </button>
          <button type="button" className="topbar-menu-item" onClick={() => openPanel('options')}>
            <Settings size={17} /> Pengaturan
          </button>
          <button type="button" className="topbar-menu-item" onClick={() => openPanel('guidebook')}>
            <BookOpen size={17} /> Guidebook
          </button>
          <button type="button" className="topbar-menu-item" aria-pressed={!muted} onClick={toggleMute}>
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />} Suara
            <span className="topbar-menu-state">{muted ? 'Mati' : 'Nyala'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const game = useGameStore((s) => (!s.activePanel ? s.game : null));
  const muted = useGameStore((s) => s.muted);
  const timeSpeedMultiplier = useGameStore((s) => s.timeSpeedMultiplier);
  const dialogueMinimized = useGameStore((s) => s.dialogueMinimized);
  const trackEditorActive = useGameStore((s) => s.trackEditor.active);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleTrackEditor = useGameStore((s) => s.toggleTrackEditor);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openFinanceBankTab = useGameStore((s) => s.openFinanceBankTab);
  const setDialogueMinimized = useGameStore((s) => s.setDialogueMinimized);
  const setPhoneApp = useGameStore((s) => s.setPhoneApp);
  const [speedOpen, setSpeedOpen] = useState(false);

  if (!game || trackEditorActive) return null;

  const { day, hhmm, hour } = formatSimClock(game.simTimeSec);
  const fuelPct = Math.round((game.fuel.currentLiters / Math.max(1, game.fuel.maxCapacityLiters)) * 100);
  const isLowFuel = isDepotFuelLow(game);
  const stars = (game.reputation / 20).toFixed(1);
  const alertCount = game.newsLog.filter((n) => n.severity === 'alert').length;
  const isPhoneActive = !dialogueMinimized;
  const hasBreakdown = Object.values(game.trainsets).some((train) => train.status === 'breakdown');
  const socialSummary = getSocialSummary(game);
  const hasViralSocial = socialSummary.viralComplaints > 0;
  const hasPhoneAlert = Boolean(game.activeScenarioId) || hasBreakdown || hasViralSocial;

  const TimeIcon = hour >= 19 || hour < 5 ? Moon : hour >= 17 || hour < 7 ? Sunrise : Sun;

  return (
    <header className="hud-topbar">
      {/* Zone 1: Brand Identity */}
      <div className="topbar-brand">
        <div className="company-crest" style={{ background: game.company.accentColor }}>
          {game.company.code}
        </div>
        <span className="company-title">{game.company.name}</span>
      </div>

      {/* Zone 2: Homogeneous 3-Segment Telemetry Capsule */}
      <div className="topbar-kpi-strip" role="group" aria-label="Ringkasan Operasi">
        <button
          type="button"
          className={`topbar-kpi-cell ${game.cash < 0 ? 'is-alert' : ''}`}
          onClick={() => (game.cash < 0 ? openFinanceBankTab() : setActivePanel('staff'))}
          title={game.cash < 0 ? 'Kas Defisit · Buka Kredit Bank & Obligasi' : 'Kas & Laporan Keuangan'}
        >
          <Wallet size={13} color={game.cash < 0 ? 'var(--vermilion)' : 'var(--emerald)'} />
          <span
            className="mono topbar-kpi-val"
            style={{ color: game.cash < 0 ? 'var(--vermilion)' : 'var(--emerald)' }}
          >
            {formatRupiahCompact(game.cash)}
          </span>
          {game.cash < 0 && (
            <span
              className="mono u-fs-8-5 u-fw-900 u-p-1-4 u-r-4 u-c-white"
              style={{ background: 'var(--vermilion)', letterSpacing: '0.03em' }}
            >
              DEFISIT
            </span>
          )}
        </button>

        <span className="topbar-kpi-sep" aria-hidden="true" />

        <button
          type="button"
          className={`topbar-kpi-cell ${isLowFuel ? 'is-alert' : ''}`}
          onClick={() => setActivePanel('depot')}
          title={`Stok Solar Depo (${fuelPct}%)`}
        >
          <Fuel size={13} color={isLowFuel ? 'var(--vermilion)' : 'var(--cobalt)'} />
          <span className="mono topbar-kpi-val">
            {(game.fuel.currentLiters / 1000).toFixed(1)}k L
          </span>
          <div className="fuel-mini-bar" aria-hidden="true">
            <div
              className="fuel-mini-fill"
              style={{
                width: `${fuelPct}%`,
                background: isLowFuel
                  ? 'var(--vermilion)'
                  : fuelPct < 45
                    ? 'var(--amber)'
                    : 'var(--emerald)',
              }}
            />
          </div>
        </button>

        <span className="topbar-kpi-sep" aria-hidden="true" />

        <button
          type="button"
          className="topbar-kpi-cell"
          onClick={() => setActivePanel('reputation')}
          title="Rincian Reputasi & Ketepatan Waktu (OTP)"
        >
          <Star size={12} color="var(--rail-orange)" fill="var(--rail-orange)" />
          <span className="mono topbar-kpi-val">{stars}</span>
          <span className="topbar-kpi-dot" aria-hidden="true">·</span>
          <span
            className="mono topbar-kpi-val"
            style={{ color: game.otpPercent >= 85 ? 'var(--emerald)' : 'var(--amber)' }}
          >
            {Math.round(game.otpPercent)}%
          </span>
        </button>
      </div>

      {/* Zone 3: Unified Clock/Tempo + Homogeneous Icon Actions */}
      <div className="topbar-controls">
        <button
          type="button"
          className="topbar-clock-pill"
          onClick={() => setSpeedOpen(!speedOpen)}
          title="Atur kecepatan waktu"
          aria-expanded={speedOpen}
        >
          <TimeIcon size={13} />
          <span className="mono topbar-clock-text">
            H{day} {hhmm}
          </span>
          <span
            className={`tempo-badge ${
              timeSpeedMultiplier === 0
                ? 'paused'
                : timeSpeedMultiplier > 1
                  ? 'boosted'
                  : game.company.tempoMode === 'realistic'
                    ? 'realistic'
                    : ''
            }`}
          >
            {timeSpeedMultiplier === 0 ? <Pause size={10} aria-label="Jeda" /> : `${timeSpeedMultiplier}×`}
          </span>
        </button>
        {speedOpen && (
          <div className="speed-menu">
            <SpeedControl />
            <button
              type="button"
              className="goal-skip"
              onClick={() => {
                setSpeedOpen(false);
                setActivePanel('cheat');
              }}
            >
              Kontrol simulasi lainnya
            </button>
          </div>
        )}

        <div className="topbar-icon-group">
          <button
            type="button"
            className={`topbar-icon-btn ${isPhoneActive ? 'active' : ''} ${
              hasPhoneAlert ? 'has-alert' : ''
            }`}
            onClick={() => {
              if (dialogueMinimized) {
                setActivePanel(null);
                if (game.tutorialStep === 'done') {
                  if (hasBreakdown) setPhoneApp('guide');
                  else if (game.activeScenarioId) setPhoneApp('chat');
                  else if (hasViralSocial) setPhoneApp('social');
                }
              }
              setDialogueMinimized(!dialogueMinimized);
            }}
            title="SepurOS, panduan dan skenario"
            aria-label={isPhoneActive ? 'Geser ponsel ke samping' : 'Buka layar ponsel'}
            aria-expanded={isPhoneActive}
          >
            <Smartphone size={14} />
            {hasPhoneAlert && <span className="topbar-icon-badge">!</span>}
          </button>

          <button
            type="button"
            className={`topbar-icon-btn ${alertCount > 0 ? 'has-alert' : ''}`}
            onClick={() => setActivePanel('news')}
            title="Log Operasi"
            aria-label="Buka Log Operasi"
          >
            <Bell size={14} />
            {alertCount > 0 && (
              <span className="topbar-icon-badge">{alertCount > 9 ? '9+' : alertCount}</span>
            )}
          </button>

          <button
            type="button"
            className="topbar-icon-btn is-secondary"
            onClick={() => setActivePanel('guidebook')}
            title="Guidebook Utama"
            aria-label="Buka Guidebook Utama"
          >
            <BookOpen size={14} />
          </button>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => toggleTrackEditor(true)}
            title="Editor Rel, Stasiun, Depo, Sinyal & Policy Peta (SimCity Mode)"
            aria-label="Buka Editor Rel dan Peta"
          >
            <Wrench size={14} />
          </button>

          <button
            type="button"
            className="topbar-icon-btn is-secondary"
            onClick={() => setActivePanel('saves')}
            title="Simpan, muat, dan menu utama"
            aria-label="Simpan dan Menu Utama"
          >
            <Save size={14} />
          </button>

          <button
            type="button"
            className="topbar-icon-btn is-secondary"
            onClick={() => setActivePanel('options')}
            title="Pengaturan Permainan (Grafis, Audio & Gameplay)"
            aria-label="Pengaturan Permainan (Options)"
          >
            <Settings size={14} />
          </button>

          <button
            type="button"
            className={`topbar-icon-btn is-secondary ${muted ? 'is-muted' : ''}`}
            onClick={toggleMute}
            title={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
            aria-label={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          <TopBarMenu muted={muted} />
        </div>
      </div>
    </header>
  );
}
