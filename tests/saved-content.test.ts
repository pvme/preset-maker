import { expect, test } from 'vitest';
import { toSavedPreset } from '../src/utility/saved-content';
import { EMPTY_SAVED_PRESET } from '../src/schemas/saved-preset-data';
test('canonical content ignores UI/metadata and owns the exact nested submitted values', () => {
  const input = { ...structuredClone(EMPTY_SAVED_PRESET), selectedSlots: ['1'], slotIndex: 1, layout: '4x7', embedSequence: 2,
    inventorySlots: [{ id: 'shark', name: 'Shark', eof_spec: ' test ' }],
    breakdown: [{ slotType: 'inventory', slotIndex: 0, description: 'Before' }] };
  const snapshot = toSavedPreset(input);
  expect(snapshot.inventorySlots).toEqual([{ id: 'shark', eof_spec: 'test' }]);
  expect(snapshot).not.toHaveProperty('layout'); expect(snapshot).not.toHaveProperty('embedSequence');
  input.breakdown[0].description = 'After'; input.inventorySlots[0].id = 'lobster';
  expect(snapshot.breakdown[0].description).toBe('Before'); expect(snapshot.inventorySlots[0].id).toBe('shark');
});
