import { useCallback, useState } from 'react';
import type { CustomLivery } from '../../sim/types';

interface History {
  past: CustomLivery[];
  present: CustomLivery;
  future: CustomLivery[];
  mergeKey?: string;
  mergedAt: number;
  saved: CustomLivery | null;
}

const LIMIT = 60;
const MERGE_MS = 900;

/** The design being edited, with undo and redo. */
export function useLiveryDraft(initial: () => { livery: CustomLivery; saved: boolean }) {
  const [history, setHistory] = useState<History>(() => {
    const { livery, saved } = initial();
    return { past: [], present: livery, future: [], mergedAt: 0, saved: saved ? livery : null };
  });

  /** Changes with the same `mergeKey` in quick succession, such as a slider drag, are one step. */
  const change = useCallback((update: (livery: CustomLivery) => CustomLivery, mergeKey?: string) => {
    const now = Date.now();
    setHistory((h) => {
      const merge = mergeKey !== undefined && h.mergeKey === mergeKey && now - h.mergedAt < MERGE_MS;
      return {
        ...h,
        past: merge ? h.past : [...h.past.slice(-LIMIT), h.present],
        present: update(h.present),
        future: [],
        mergeKey,
        mergedAt: now,
      };
    });
  }, []);

  const undo = useCallback(
    () =>
      setHistory((h) =>
        h.past.length
          ? { ...h, past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], mergeKey: undefined }
          : h
      ),
    []
  );
  const redo = useCallback(
    () =>
      setHistory((h) =>
        h.future.length
          ? { ...h, past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), mergeKey: undefined }
          : h
      ),
    []
  );
  const load = useCallback((livery: CustomLivery, saved: boolean) => {
    setHistory({ past: [], present: livery, future: [], mergedAt: 0, saved: saved ? livery : null });
  }, []);
  const markSaved = useCallback(() => setHistory((h) => ({ ...h, saved: h.present })), []);

  return {
    livery: history.present,
    dirty: history.present !== history.saved,
    /** False for a design that was opened and never touched */
    touched: history.past.length > 0 && history.present !== history.saved,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    change,
    undo,
    redo,
    load,
    markSaved,
  };
}
