import type { LiveryVariant } from '../sim/types';
import { createLayer } from './model';

export interface LiveryPreset {
  id: string;
  label: string;
  /** Builds the design in the two colours of the company. */
  build: (primary: string, accent: string, name: string) => LiveryVariant;
}

// Lettering keeps clear of the vent that several coaches have in the middle of the lower wall
const DARK = '#1e293b';
const WHITE = '#f8fafc';

const design = (
  bodyColor: string,
  layers: LiveryVariant['layers'],
  roofColor = '#475569',
  finish: LiveryVariant['finish'] = 'painted'
): LiveryVariant => ({ bodyColor, roofColor, finish, layers });

export const LIVERY_PRESETS: readonly LiveryPreset[] = [
  {
    id: 'garis',
    label: 'Garis Ganda',
    build: (p, a, name) =>
      design(WHITE, [
        createLayer('stripe', { y: 0.8, h: 0.2, color: p }),
        createLayer('stripe', { y: 0.66, h: 0.05, color: a }),
        createLayer('text', { x: 0.33, y: 0.8, h: 0.12, color: WHITE, text: name }),
      ]),
  },
  {
    id: 'lengkung',
    label: 'Lengkung',
    build: (p, a, name) =>
      design(WHITE, [
        createLayer('swoosh', { y: 0.58, h: 0.5, color: a }),
        createLayer('swoosh', { y: 0.68, h: 0.5, color: p }),
        createLayer('text', { x: 0.32, y: 0.85, h: 0.13, color: WHITE, text: name }),
      ]),
  },
  {
    id: 'selendang',
    label: 'Selendang',
    build: (p, a, name) =>
      design(WHITE, [
        createLayer('block', { x: 0.06, w: 0.2, tilt: 35, color: p }),
        createLayer('sash', { x: 0.21, w: 0.025, tilt: 35, count: 2, color: a }),
        createLayer('stripe', { y: 0.93, h: 0.1, color: p }),
        createLayer('text', { x: 0.7, y: 0.8, color: p, text: name }),
      ]),
  },
  {
    id: 'panah',
    label: 'Panah Cepat',
    build: (p, a, name) =>
      design('#e2e8f0', [
        createLayer('wedge', { x: 0.35, y: 0.78, w: 0.7, h: 0.44, color: p }),
        createLayer('chevron', { x: 0.8, y: 0.5, w: 0.02, h: 1, count: 4, color: a }),
        createLayer('text', { x: 0.17, y: 0.85, h: 0.11, color: WHITE, text: name }),
      ], '#64748b', 'stainless'),
  },
  {
    id: 'senja',
    label: 'Gradasi Senja',
    build: (p, a, name) =>
      design(p, [
        createLayer('gradient', { x: 0.3, w: 0.6, color: a }),
        createLayer('stripe', { y: 0.96, h: 0.06, color: WHITE }),
        createLayer('text', { x: 0.7, y: 0.8, color: WHITE, text: name }),
      ], DARK),
  },
  {
    id: 'kawung',
    label: 'Kawung',
    build: (p, a, name) =>
      design('#f5ebd6', [
        createLayer('stripe', { y: 0.82, h: 0.36, color: p }),
        createLayer('kawung', { x: 0.17, y: 0.82, w: 0.34, h: 0.36, scale: 0.5, color: a, color2: p }),
        createLayer('stripe', { y: 0.62, h: 0.035, color: a }),
        createLayer('text', { x: 0.7, y: 0.82, color: '#f5ebd6', text: name }),
      ], '#57534e'),
  },
  {
    id: 'parang',
    label: 'Parang',
    build: (p, a, name) =>
      design(WHITE, [
        createLayer('parang', { x: 0.84, y: 0.5, w: 0.34, h: 1, tilt: 30, scale: 0.7, color: a, color2: p }),
        createLayer('stripe', { y: 0.94, h: 0.12, color: p }),
        createLayer('text', { x: 0.32, y: 0.79, color: p, text: name }),
      ]),
  },
  {
    id: 'mega-mendung',
    label: 'Mega Mendung',
    build: (p, a, name) =>
      design(WHITE, [
        createLayer('megamendung', { x: 0.5, y: 0.8, w: 1, h: 0.4, scale: 0.9, color: p, color2: '#dbeafe' }),
        createLayer('stripe', { y: 0.59, h: 0.04, color: a }),
        createLayer('text', { y: 0.08, h: 0.09, color: p, text: name }),
      ]),
  },
  { id: 'polos', label: 'Polos', build: () => design(WHITE, []) },
];
