import { useId, useState } from 'react';
import type { DemandHistoryPoint } from '../sim/demandHistory';

const number = new Intl.NumberFormat('id-ID');
const sourceLabels = {
  baseline: 'Model praoperasi',
  estimated: 'Estimasi ulang',
  saved: 'Model dari data harian',
  today: 'Estimasi hari ini',
};

export function DailyDemandChart({ history }: { history: DemandHistoryPoint[] }) {
  const titleId = useId();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const active = history.find((point) => point.day === selectedDay) ?? history.at(-1);
  if (!active) return null;
  const max = Math.max(1, ...history.map((point) => point.total));

  return (
    <section className="daily-demand-chart" aria-labelledby={titleId}>
      <div className="ops-section-heading">
        <h3 id={titleId}>Demand 7 Hari</h3>
        <strong className="mono">{number.format(active.total)} pax</strong>
      </div>
      <div className="daily-demand-bars">
        {history.map((point) => (
          <button
            key={point.day}
            type="button"
            data-source={point.source}
            aria-pressed={active.day === point.day}
            aria-label={`Hari ${point.day}, ${number.format(point.total)} penumpang, ${sourceLabels[point.source]}`}
            title={`${number.format(point.total)} pax / ${sourceLabels[point.source]}`}
            onClick={() => setSelectedDay(point.day)}
          >
            <span className="daily-demand-bar"><span style={{ height: `${point.total / max * 100}%` }} /></span>
            <span className="mono">{point.day < 1 ? point.day : `H${point.day}`}</span>
          </button>
        ))}
      </div>
      <div className="daily-demand-caption" aria-live="polite">
        <span>{sourceLabels[active.source]}</span>
        <span className="mono">Eko {number.format(active.economy)} / Eks {number.format(active.executive)} / Lux {number.format(active.luxury)}</span>
      </div>
    </section>
  );
}
