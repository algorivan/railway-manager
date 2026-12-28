import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MenuPage } from './MenuPage';

function render(props: Partial<Parameters<typeof MenuPage>[0]> = {}) {
  return renderToStaticMarkup(
    <MenuPage
      title="Pengaturan"
      position="current"
      instant={false}
      onBack={() => undefined}
      onGone={() => undefined}
      {...props}
    >
      {(settled) => <p>{settled ? 'sudah tiba' : 'masih bergeser'}</p>}
    </MenuPage>
  );
}

describe('MenuPage', () => {
  it('starts outside the screen, with its title, a back button and its content', () => {
    const html = render({ step: '1 dari 2' });
    expect(html).toContain('mm-page is-ahead');
    expect(html).toContain('<h2>Pengaturan</h2>');
    expect(html).toContain('1 dari 2');
    expect(html).toContain('aria-label="Kembali"');
    expect(html).toContain('masih bergeser');
    expect(html).not.toContain('inert');
  });

  it('is in place at once when motion is reduced', () => {
    const html = render({ instant: true });
    expect(html).toContain('mm-page is-current');
    expect(html).toContain('sudah tiba');
  });

  it('cannot be used while it is covered or leaving', () => {
    expect(render({ position: 'covered' })).toMatch(/is-covered[^>]*inert/);
    expect(render({ position: 'leaving' })).toMatch(/is-ahead[^>]*inert/);
  });
});
