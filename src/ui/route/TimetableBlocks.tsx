import { formatMinutesWithDay, type TimetableTripBlock } from '../../sim/engine';

interface TimetableBlocksProps {
  blocks: TimetableTripBlock[];
  origCode: string;
  destCode: string;
}

/** Jadwal sebagai blok 24 jam. */
export function TimetableBlocks({ blocks, origCode, destCode }: TimetableBlocksProps) {
  return (
    <div>
      <div className="u-flex u-between u-fs-10 u-mb-4">
        <span className="u-fw-800" style={{ textTransform: 'uppercase' }}>
          BLOK PERJALANAN HARIAN (00:00 – 24:00)
        </span>
        <span className="u-flex u-gap-8 u-fs-9-5">
          <span className="u-c-cobalt u-fw-800">■ Berangkat</span>
          <span className="u-c-muted u-fw-800">▤ Langsir</span>
          <span className="u-c-vermilion u-fw-800">■ Kembali</span>
        </span>
      </div>

      <div className="timetable-grid">
        <div className="timetable-axis">
          <div className="u-p-4-6 u-text-center" style={{ borderRight: '1px solid var(--rule-soft)' }}>
            DINAS
          </div>
          <div className="timetable-hours mono">
            <span>00</span>
            <span>04</span>
            <span>08</span>
            <span>12</span>
            <span>16</span>
            <span>20</span>
            <span>24</span>
          </div>
        </div>

        {blocks.map((b) => {
          const toWrappedSlices = (startMin: number, endMin: number) => {
            const slices: Array<{ left: number; width: number; isH1: boolean }> = [];
            if (endMin <= startMin) return slices;
            let cur = startMin;
            for (let guard = 0; guard < 3 && cur < endMin; guard++) {
              const day = Math.floor(cur / 1440);
              const nextMid = (day + 1) * 1440;
              const segEnd = Math.min(endMin, nextMid);
              const l = ((cur - day * 1440) / 1440) * 100;
              const w = Math.max(1.2, ((segEnd - cur) / 1440) * 100);
              slices.push({ left: l, width: Math.min(100 - l, w), isH1: day > 0 });
              cur = segEnd;
            }
            return slices;
          };

          const outSlices = toWrappedSlices(b.outboundStartMin, b.outboundEndMin);
          const turnSlices = toWrappedSlices(b.outboundEndMin, b.returnStartMin);
          const retSlices = toWrappedSlices(b.returnStartMin, b.returnEndMin);

          return (
            <div key={b.tripNo} className="timetable-row">
              <div className="timetable-row-label mono">PP #{b.tripNo}</div>
              <div className="timetable-track">
                {outSlices.map((s, i) => (
                  <div
                    key={`o_${i}`}
                    className="tt-block outbound"
                    style={{ left: `${s.left}%`, width: `${s.width}%` }}
                    title={`Berangkat ${formatMinutesWithDay(b.outboundStartMin)}–${formatMinutesWithDay(b.outboundEndMin)}`}
                  >
                    {s.isH1 ? `+1 ${origCode}→${destCode}` : `${origCode}→${destCode}`}
                  </div>
                ))}
                {turnSlices.map((s, i) => (
                  <div
                    key={`t_${i}`}
                    className="tt-block turnaround"
                    style={{ left: `${s.left}%`, width: `${s.width}%` }}
                    title={`Jeda langsir ${b.turnaroundMin} menit`}
                  />
                ))}
                {retSlices.map((s, i) => (
                  <div
                    key={`r_${i}`}
                    className="tt-block return"
                    style={{ left: `${s.left}%`, width: `${s.width}%` }}
                    title={`Kembali ${formatMinutesWithDay(b.returnStartMin)}–${formatMinutesWithDay(b.returnEndMin)}`}
                  >
                    {s.isH1 ? `+1 ${destCode}→${origCode}` : `${destCode}→${origCode}`}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
