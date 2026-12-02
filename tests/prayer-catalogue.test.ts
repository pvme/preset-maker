import { afterEach, expect, test, vi } from 'vitest';
import { loadEmojis } from '../src/emoji/loadEmojis';
afterEach(() => vi.unstubAllGlobals());
test('catalogue uses explicit prayer types independently of category and excludes creature categories', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ categories: [
    { name: 'Prayers', emojis: [
      { id: 'soulsplit', name: 'Soul Split', image: 'soulsplit.png', preset_type: 'prayer' },
      { id: 'untyped', name: 'Untyped' },
    ] },
    { name: 'Items', emojis: [
      { id: 'shark', name: 'Shark', preset_type: 'item' },
      { id: 'turmoil', name: 'Turmoil', preset_type: 'prayer' },
    ] },
    { name: 'Invention & Perks', emojis: [{ id: 'perk', name: 'Perk', image: 'perk.png' }] },
    { name: 'Status, Effects and Icons', emojis: [{ id: 'status', name: 'Status', image: 'status.png' }] },
    { name: ' \tSLAYER creatures\n', emojis: [{ id: 'abyssaldemon', name: 'Abyssal demon', preset_type: 'item' }] },
    { name: '\t boss/nPCs ', emojis: [{ id: 'vorago', name: 'Vorago', preset_type: 'item' }] },
    { name: '\n NpCs \t', emojis: [{ id: 'hans', name: 'Hans', preset_type: 'item' }] },
  ] }) }));
  const maps = await loadEmojis();
  expect(maps.get('soulsplit')?.preset_type).toBe('prayer');
  expect(maps.get('soulsplit')?.category).toBe('Prayers');
  expect(maps.getUrl('soulsplit')).toBe('https://img.pvme.io/images/soulsplit.png');
  expect(maps.byType.prayer.map(item => item.id)).toEqual(['soulsplit', 'turmoil']);
  expect(maps.get('untyped')?.preset_type).toBeUndefined();
  expect(maps.get('shark')?.preset_type).toBe('item');
  for (const id of ['perk', 'status']) expect(maps.getUrl(id)).toBe(`https://img.pvme.io/images/${id}.png`);
  for (const id of ['abyssaldemon', 'vorago', 'hans']) expect(maps.get(id)).toBeUndefined();
});
