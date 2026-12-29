import { Camera, CloudRain, Eye, Pause, Play, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

/** The bar fades out after this long without any input */
const IDLE_AFTER_MS = 2800;

/** The only controls left in cinematic mode: time, weather, camera angle and the way back */
export function Station3DCinematicBar({
  clock,
  paused,
  raining,
  cameraLabel,
  onTogglePause,
  onToggleWeather,
  onNextCamera,
  onExit,
}: {
  clock: string;
  paused: boolean;
  raining: boolean;
  cameraLabel: string;
  onTogglePause: () => void;
  onToggleWeather: () => void;
  onNextCamera: () => void;
  onExit: () => void;
}) {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), IDLE_AFTER_MS);
    };
    wake();
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  return (
    <div className={`st3d-cine-bar${idle ? ' is-idle' : ''}`} role="toolbar" aria-label="Kontrol mode sinematik">
      <button type="button" className="st3d-cine-btn" aria-pressed={paused} onClick={onTogglePause}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
        <span className="mono">{clock}</span>
      </button>
      <button type="button" className="st3d-cine-btn" aria-pressed={raining} onClick={onToggleWeather}>
        {raining ? <CloudRain size={15} /> : <Sun size={15} />}
        <span>{raining ? 'Hujan' : 'Cerah'}</span>
      </button>
      <button type="button" className="st3d-cine-btn" aria-label={`Ganti sudut kamera, sekarang ${cameraLabel}`} onClick={onNextCamera}>
        <Camera size={15} />
        <span>{cameraLabel}</span>
      </button>
      <button type="button" className="st3d-cine-btn is-exit" title="Tampilkan menu (H)" onClick={onExit}>
        <Eye size={15} />
        <span>Menu</span>
      </button>
    </div>
  );
}
