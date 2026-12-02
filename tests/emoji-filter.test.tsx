import { afterEach, expect, test } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useEmojiFilter } from '../src/components/EmojiSelectDialog/useEmojiFilter';
import type { EmojiEntry, EmojiMaps } from '../src/emoji/types';
import { SlotType } from '../src/schemas/slot-type';

afterEach(cleanup);

function filter(entries: EmojiEntry[], slotType: SlotType) {
  const byId = Object.fromEntries(entries.map(entry => [entry.id, entry]));
  const maps: EmojiMaps = {
    byId, byAlias: {}, byType: {}, bySlot: {},
    get: id => byId[id], resolve: id => id, getUrl: () => undefined,
  };
  return renderHook(() => useEmojiFilter({ maps, slotType, slotIndex: 0, slotKey: '', selectedIndices: [] })).result;
}

test.each([
  'Abilities - Magic', 'Abilities - Ranged', 'Abilities - Melee',
  'Abilities - Necromancy', 'Abilities - Defence / Constitution', 'Abilities - Other',
  'Prayers', 'Relics', 'Components', 'NPCs', 'Pets', 'Teleports', 'Legacy Auras',
  'Status, Effects and Icons', 'Magic Abilities', 'Ranged Abilities', 'Melee abilities', 'Necromancy abilities',
  'Defence and Constitution Abilities', 'Unlockable Abilities', 'Ability targetting',
  'Invention Components and Gizmo Shells', 'Boss/NPCs', 'Slayer Creatures', 'Boss Pets',
])('%s is excluded from inventory and gear options, searches and recent items', category => {
  const entries = [
    { id: 'excluded', name: 'Excluded', category: ` \t${category.toUpperCase()}\n `, preset_type: 'item', preset_slot: 1 },
    { id: 'helm', name: 'Helm', category: 'Magic Gear', preset_type: 'item', preset_slot: 1 },
  ];
  for (const slotType of [SlotType.Inventory, SlotType.Equipment]) {
    const result = filter(entries, slotType);
    expect(result.current.options).toEqual([{ id: 'helm' }]);
    expect(result.current.filterOptions(result.current.options, { inputValue: 'excluded' })).toEqual([]);
    expect(result.current.filterRecent('excluded')).toBe(false);
    expect(result.current.filterRecent('helm')).toBe(true);
  }
});

test.each([
  [SlotType.Prayer, 'prayer', 'Prayers', undefined],
  [SlotType.Relic, 'relic', 'Relics', undefined],
  [SlotType.Familiar, 'familiar', 'Pets', undefined],
  [SlotType.Aspect, 'aspect', 'Abilities - Other', undefined],
  [SlotType.AmmoSpells, 'ammo', 'Components', undefined],
  [SlotType.AmmoSpells, 'spell', 'Abilities - Magic', undefined],
  [SlotType.AmmoSpells, 'item', 'Abilities - Ranged', 9],
  [SlotType.Aspect, 'aspect', 'Status, Effects and Icons', undefined],
] as const)('dedicated selector %s retains %s entries in %s', (slotType, preset_type, category, preset_slot) => {
  const result = filter([
    { id: 'special', name: 'Special', category, preset_type, preset_slot },
    { id: 'shark', name: 'Shark', preset_type: 'item' },
  ], slotType);
  expect(result.current.options).toEqual([{ id: 'special' }]);
  expect(result.current.filterRecent('special')).toBe(true);
  expect(result.current.filterRecent('shark')).toBe(false);
});

