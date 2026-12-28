import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../store/useGameStore';
import { BootLoadingScreen, NotificationOverlay } from './NotificationOverlay';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function bindStore(overrides: Record<string, unknown>) {
  const storeObj = {
    actionLoading: null,
    toasts: [],
    dismissToast: vi.fn(),
    ...overrides,
  };
  vi.mocked(useGameStore).mockImplementation(
    ((selector?: (s: Record<string, unknown>) => unknown) =>
      selector ? selector(storeObj) : storeObj) as never
  );
}

describe('NotificationOverlay & BootLoadingScreen', () => {
  it('renders rail-styled boot loading screen with spinner and animated track bar', () => {
    const html = renderToStaticMarkup(<BootLoadingScreen label="Memuat Data Rel..." />);
    expect(html).toContain('boot-loading-card');
    expect(html).toContain('SEPUR SIMULATOR');
    expect(html).toContain('Memuat Data Rel...');
    expect(html).toContain('boot-loading-bar');
  });

  it('renders action loading pill and stacked pop-up toast notifications across tones', () => {
    bindStore({
      actionLoading: { id: 'a1', label: 'Menyimpan Grafik GAPEKA 24 Jam...' },
      toasts: [
        {
          id: 't1',
          title: 'GAPEKA KA Parahyangan Disimpan',
          message: '2× PP/hari aktif berlaku pada jaringan.',
          tone: 'success',
          createdAtMs: 1000,
          durationMs: 3400,
        },
        {
          id: 't2',
          title: 'Kereta Penolong Dikerahkan!',
          message: 'Unit NR meluncur mengevakuasi armada mogok.',
          tone: 'warning',
          createdAtMs: 1001,
          durationMs: 4000,
        },
      ],
    });

    const html = renderToStaticMarkup(<NotificationOverlay />);
    expect(html).toContain('action-loading-pill');
    expect(html).toContain('Menyimpan Grafik GAPEKA 24 Jam...');
    expect(html).toContain('toast-popup-stack');
    expect(html).toContain('tone-success');
    expect(html).toContain('tone-warning');
    expect(html).toContain('GAPEKA KA Parahyangan Disimpan');
    expect(html).toContain('Kereta Penolong Dikerahkan!');
    expect(html).toContain('toast-popup-progress');
  });
});
