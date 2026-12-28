import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { series } from '../sim/commuter';
import { SeriesOptions } from './CommuterPanel';

describe('KRL series picker', () => {
  it('shows spoof names but submits the saved series key', () => {
    const html = renderToStaticMarkup(
      <select>
        <SeriesOptions modernUnlocked />
      </select>
    );
    expect(html).toContain('<option value="Tokyu 8500">Toyku 8500</option>');
    expect(html).toContain('<option value="KfW i9000">KWf i9000</option>');
    const values = [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
    expect(values).toEqual(Object.keys(series));
  });
});
