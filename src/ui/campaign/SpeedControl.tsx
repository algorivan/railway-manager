import { Pause } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

const SPEEDS = [0, 1, 10, 30, 60, 120] as const;

/** Tombol kecepatan waktu, dipakai di pil jam dan di kartu tujuan yang menunggu kereta */
export function SpeedControl() {
  const current = useGameStore((s) => s.timeSpeedMultiplier);
  const setTimeSpeedMultiplier = useGameStore((s) => s.setTimeSpeedMultiplier);
  return (
    <div className="speed-control" role="group" aria-label="Kecepatan waktu" data-guide="speed">
      {SPEEDS.map((speed) => (
        <button
          key={speed}
          type="button"
          className={current === speed ? 'is-active' : ''}
          aria-pressed={current === speed}
          aria-label={speed === 0 ? 'Jeda' : `Kecepatan ${speed} kali`}
          onClick={() => setTimeSpeedMultiplier(speed)}
        >
          {speed === 0 ? <Pause size={14} aria-hidden="true" /> : `${speed}×`}
        </button>
      ))}
    </div>
  );
}
