const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePresetToV2 } = require('../lib/normalizePreset.js');

test('prayers survive upload normalization followed by retrieval normalization', () => {
  const prayers = [{ id: 'soulsplit' }, { id: 'turmoil' }, { id: 'protectmelee' }];
  const saved = normalizePresetToV2({ presetName: 'Prayer round trip', prayers });
  assert.deepEqual(saved.prayers, prayers);
  const loaded = normalizePresetToV2(saved);
  assert.deepEqual(loaded.prayers, prayers);
});

test('legacy presets have three empty prayer slots', () => {
  assert.deepEqual(normalizePresetToV2({}).prayers, [{ id: '' }, { id: '' }, { id: '' }]);
});

test('prayers normalize strings and labels, preserve gaps, and cap at three', () => {
  const preset = normalizePresetToV2({ prayers: ['soulsplit', null, { label: 'turmoil' }, { id: 'affliction' }] });
  assert.deepEqual(preset.prayers, [{ id: 'soulsplit' }, { id: '' }, { id: 'turmoil' }]);
});

test('invalid prayer lists default to empty slots', () => {
  for (const prayers of [null, 'soulsplit', {}]) {
    assert.deepEqual(normalizePresetToV2({ prayers }).prayers, [{ id: '' }, { id: '' }, { id: '' }]);
  }
});
