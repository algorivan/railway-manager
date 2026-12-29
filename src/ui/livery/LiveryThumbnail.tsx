import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getLiveryImage, getLiveryImageRevision, subscribeLiveryImages } from '../../livery/imageStore';
import type { LiveryRole } from '../../livery/model';
import { paintLiveryThumbnail } from '../../livery/painter';
import type { LiveryVariant } from '../../sim/types';

/** Small flat side view of a livery. */
export function LiveryThumbnail({ variant, role = 'coach' }: { variant: LiveryVariant; role?: LiveryRole }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const revision = useSyncExternalStore(subscribeLiveryImages, getLiveryImageRevision, getLiveryImageRevision);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) paintLiveryThumbnail(ctx, canvas.width, canvas.height, variant, role, getLiveryImage);
  }, [variant, role, revision]);
  return <canvas ref={ref} className="lv-thumb" width={480} height={68} aria-hidden="true" />;
}
