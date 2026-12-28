import { describe, expect, it } from 'vitest';
import { openPageIds, showPages, type MenuLayer } from './menuPages';

const open = (...ids: MenuLayer['id'][]): MenuLayer[] => ids.map((id) => ({ id, leaving: false }));

describe('menu pages', () => {
  it('puts a new page on top and keeps the pages below it', () => {
    expect(showPages(open('saves'), ['saves', 'new_mode', 'new_profile'])).toEqual(
      open('saves', 'new_mode', 'new_profile')
    );
  });

  it('slides out only the page the player was looking at', () => {
    const layers = showPages(open('saves', 'new_mode', 'new_profile'), []);
    expect(layers).toEqual([{ id: 'new_profile', leaving: true }]);
    expect(openPageIds(layers)).toEqual([]);
  });

  it('goes back one page at a time', () => {
    const layers = showPages(open('new_mode', 'new_profile'), ['new_mode']);
    expect(layers).toEqual([...open('new_mode'), { id: 'new_profile', leaving: true }]);
    expect(openPageIds(layers)).toEqual(['new_mode']);
  });

  it('keeps a page that is still sliding out while the next one opens', () => {
    const leaving = showPages(open('options'), []);
    expect(showPages(leaving, ['guidebook'])).toEqual([
      ...open('guidebook'),
      { id: 'options', leaving: true },
    ]);
  });

  it('turns a leaving page around when it is opened again', () => {
    expect(showPages(showPages(open('options'), []), ['options'])).toEqual(open('options'));
  });

  it('drops the old page at once without animation', () => {
    expect(showPages(open('new_mode', 'new_profile'), ['new_mode'], false)).toEqual(open('new_mode'));
  });
});
