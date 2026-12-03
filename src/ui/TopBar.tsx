import { Bell, Fuel, Moon, Smartphone, Star, Sun, Sunrise, Volume2, VolumeX, Wallet, Zap } from 'lucide-react';
import { formatSimClock, getTempoMultiplier } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';

export function TopBar() {
  const game = useGameStore((s) => s.game);
  const muted = useGameStore((s) => s.muted);
  const timeSpeedMultiplier = useGameStore((s) => s.timeSpeedMultiplier);
  const dialogueMinimized = useGameStore((s) => s.dialogueMinimized);
  const postTutorialDialogueSceneId = useGameStore((s) => s.postTutorialDialogueSceneId);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setDialogueMinimized = useGameStore((s) => s.setDialogueMinimized);
  const openPostTutorialDialogue = useGameStore((s) => s.openPostTutorialDialogue);
  const closePostTutorialDialogue = useGameStore((s) => s.closePostTutorialDialogue);

  if (!game) return null;

  const { day, hhmm, hour } = formatSimClock(game.simTimeSec);
  const effectiveTempo = getTempoMultiplier(game.company.tempoMode) * timeSpeedMultiplier;
  const fuelPct = Math.round((game.fuel.currentLiters / Math.max(1, game.fuel.maxCapacityLiters)) * 100);
  const isLowFuel = fuelPct <= 20;
  const stars = (game.reputation / 20).toFixed(1);
  const alertCount = game.newsLog.filter((n) => n.severity === 'alert').length;

  const TimeIcon = hour >= 19 || hour < 5 ? Moon : hour >= 17 || hour < 7 ? Sunrise : Sun;

  return (
    <header className="hud-topbar">
      <div className="hud-top-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <div className="company-crest" style={{ background: game.company.accentColor }}>
            {game.company.code}
          </div>
          <span
            className="company-title"
            style={{
              fontWeight: 800,
              fontSize: 13.5,
              color: '#ffffff',
              textTransform: 'uppercase',
              letterSpacing: 0.4,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 185,
            }}
          >
            {game.company.name}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className="hud-pill compact clickable"
            onClick={() => setActivePanel('cheat')}
            title="Atur Kecepatan Waktu & Menu Cheat"
          >
            <TimeIcon size={12} color="var(--cobalt)" />
            <span className="mono" style={{ fontSize: 11.5 }}>
              H{day} {hhmm}
            </span>
            <span
              className={`tempo-badge ${game.company.tempoMode === 'realistic' ? 'realistic' : ''}`}
              style={
                timeSpeedMultiplier === 0
                  ? { background: 'var(--vermilion)', color: '#fff' }
                  : timeSpeedMultiplier > 1
                    ? { background: 'var(--amber)', color: '#fff' }
                    : undefined
              }
            >
              {timeSpeedMultiplier === 0 ? '⏸' : `${effectiveTempo}×`}
            </span>
          </button>

          <button
            type="button"
            className="hud-pill compact clickable"
            onClick={() => setActivePanel('cheat')}
            title="Menu Cheat & Percepat Waktu"
          >
            <Zap size={13} color={timeSpeedMultiplier > 1 ? 'var(--amber)' : 'var(--cobalt)'} />
          </button>

          <button
            type="button"
            className="hud-pill compact clickable"
            onClick={() => {
              setActivePanel(null);
              if (game.tutorialStep !== 'done' || game.activeScenarioId) {
                setDialogueMinimized(!dialogueMinimized);
              } else if (postTutorialDialogueSceneId && !dialogueMinimized) {
                closePostTutorialDialogue();
              } else {
                openPostTutorialDialogue();
              }
            }}
            title="Buka SepurChat — Panduan & Skenario Direksi"
          >
            <Smartphone
              size={13}
              color={
                game.activeScenarioId
                  ? 'var(--vermilion)'
                  : (game.tutorialStep !== 'done' && !dialogueMinimized) ||
                      postTutorialDialogueSceneId
                    ? 'var(--cobalt)'
                    : 'var(--ink)'
              }
            />
            {game.activeScenarioId && (
              <span
                className="mono"
                style={{ fontSize: 10, fontWeight: 800, color: 'var(--vermilion)' }}
              >
                1
              </span>
            )}
          </button>

          <button
            type="button"
            className="hud-pill compact clickable"
            onClick={() => setActivePanel('news')}
            title="Log Operasi"
          >
            <Bell size={13} color={alertCount > 0 ? 'var(--vermilion)' : 'var(--ink)'} />
            {alertCount > 0 && (
              <span className="mono" style={{ color: 'var(--vermilion)', fontSize: 10 }}>
                {alertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="hud-pill compact clickable"
            onClick={toggleMute}
            title={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
          >
            {muted ? <VolumeX size={13} color="var(--muted)" /> : <Volume2 size={13} color="var(--ink)" />}
          </button>
        </div>
      </div>

      <div className="hud-top-row">
        <button
          type="button"
          className="hud-pill compact clickable"
          onClick={() => setActivePanel('staff')}
          style={{ flex: 1, justifyContent: 'center' }}
        >
          <Wallet size={13} color="var(--emerald)" />
          <span
            className="mono"
            style={{ fontSize: 12, color: game.cash < 0 ? 'var(--vermilion)' : 'var(--emerald)' }}
          >
            {formatRupiahCompact(game.cash)}
          </span>
        </button>

        <button
          type="button"
          className={`hud-pill compact clickable ${isLowFuel ? 'low-fuel' : ''}`}
          onClick={() => setActivePanel('depot')}
          style={{ flex: 1, justifyContent: 'center' }}
        >
          <Fuel size={13} color={isLowFuel ? 'var(--vermilion)' : 'var(--cobalt)'} />
          <div className="fuel-mini-bar">
            <div
              className="fuel-mini-fill"
              style={{
                width: `${fuelPct}%`,
                background: isLowFuel ? 'var(--vermilion)' : fuelPct < 45 ? 'var(--amber)' : 'var(--emerald)',
              }}
            />
          </div>
          <span className="mono" style={{ fontSize: 11 }}>
            {(game.fuel.currentLiters / 1000).toFixed(1)}k L
          </span>
        </button>

        <button
          type="button"
          className="hud-pill compact clickable"
          style={{ justifyContent: 'center' }}
          onClick={() => setActivePanel('reputation')}
          title="Lihat Rincian Faktor Reputasi & OTP"
        >
          <Star size={12} color="var(--cobalt)" fill="var(--cobalt)" />
          <span className="mono" style={{ fontSize: 11 }}>{stars}</span>
          <span style={{ opacity: 0.35 }}>|</span>
          <span
            className="mono"
            style={{ fontSize: 11, color: game.otpPercent >= 85 ? 'var(--emerald)' : 'var(--amber)' }}
          >
            {Math.round(game.otpPercent)}%
          </span>
        </button>
      </div>
    </header>
  );
}
