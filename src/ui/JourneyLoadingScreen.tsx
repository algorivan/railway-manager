import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import sceneHtml from '../boot/journeyScene.html?raw';
import { DEFAULT_GAME_SETTINGS } from '../sim/gameSettings';
import { useGameStore } from '../store/useGameStore';
import { resolveDioramaTheme, type DioramaTheme } from './menu/dutyDayPalettes';
import { JOURNEY_TIPS, getJourneyView, type LaunchState } from './menu/journeyStages';

const SCENE = { __html: sceneHtml.split('%BASE_URL%').join(import.meta.env.BASE_URL) };
const LEAVE_MS = 320;

/** Full-screen train journey. Its styles live in src/boot/journey.css, inlined by index.html. */
export function JourneyLoadingScreen({
  launch,
  theme,
  still = false,
  leaving = false,
  onCovered,
}: {
  launch: LaunchState;
  theme: DioramaTheme;
  still?: boolean;
  leaving?: boolean;
  onCovered?: () => void;
}) {
  const [tip] = useState(() => JOURNEY_TIPS[Math.floor(Math.random() * JOURNEY_TIPS.length)]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const view = getJourneyView(launch);
  const progress = launch.done && leaving ? 1 : view.progress;

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!leaving || !el) return;
    // Fade from wherever the entrance got to, so a quick load never flashes the full screen
    el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], {
      duration: LEAVE_MS,
      easing: 'ease',
      fill: 'forwards',
    });
  }, [leaving]);

  return (
    <div
      ref={rootRef}
      className={`jl is-overlay${still ? ' is-still' : ''}${leaving ? ' is-leaving' : ''}`}
      data-theme={theme}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === 'jl-show') onCovered?.();
      }}
    >
      <div className="jl-backdrop" dangerouslySetInnerHTML={SCENE} />
      <div className="jl-panel">
        <div className="jl-name">{launch.title}</div>
        <div className="jl-label">
          <span role="status">{view.label}</span>
          {launch.percent !== null && <span aria-hidden="true"> {launch.percent}%</span>}
        </div>
        <div
          className="jl-line"
          style={{ '--jl-p': progress } as CSSProperties}
          role="progressbar"
          aria-label="Kemajuan memuat"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <i className="jl-fill" />
          {view.stops.map((s) => (
            <div key={s.id} className={`jl-stop${s.done ? ' is-done' : ''}`} style={{ left: `${s.at * 100}%` }}>
              <span>{s.name}</span>
            </div>
          ))}
          <i className="jl-marker" />
        </div>
        <p className="jl-tip">{tip}</p>
      </div>
    </div>
  );
}

/**
 * Keeps one loading screen on top while a game opens, from the button press until the map has
 * drawn its first frame. Loads shorter than about half a second never show it.
 */
export function JourneyLoadingGate() {
  const launch = useGameStore((s) => s.launch);
  const arrived = useGameStore((s) => Boolean(s.launch?.done && (s.mapReady || s.showMainMenu)));
  const settings = useGameStore((s) => s.settings ?? DEFAULT_GAME_SETTINGS);
  const setLaunchCovered = useGameStore((s) => s.setLaunchCovered);
  const endLaunch = useGameStore((s) => s.endLaunch);

  useEffect(() => {
    if (!arrived) return;
    const timer = window.setTimeout(endLaunch, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [arrived, endLaunch]);

  if (!launch) return null;
  return (
    <JourneyLoadingScreen
      launch={launch}
      theme={resolveDioramaTheme(settings.defaultDioramaTheme)}
      still={settings.reduceMotion}
      leaving={arrived}
      onCovered={setLaunchCovered}
    />
  );
}
