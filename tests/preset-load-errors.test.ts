import { beforeEach, expect, test, vi } from 'vitest';
import { loadPresetById } from '../src/storage/preset-storage';

const mocks = vi.hoisted(() => ({ local: vi.fn(), cloud: vi.fn(), normalize: vi.fn() }));
vi.mock('../src/storage/LocalPresetStorage', () => ({ LocalPresetStorage: { getPreset: mocks.local } }));
vi.mock('../src/storage/CloudPresetStorage', () => ({ CloudPresetStorage: { getPreset: mocks.cloud } }));
vi.mock('../src/redux/store/reducers/normalizePreset', () => ({ normalizePreset: mocks.normalize }));
beforeEach(() => { vi.resetAllMocks(); mocks.normalize.mockImplementation(data => data); });

test('only a missing browser preset triggers an API lookup', async () => {
  mocks.local.mockRejectedValue(Object.assign(new Error('missing'), { code: 'LOCAL_PRESET_NOT_FOUND' }));
  mocks.cloud.mockResolvedValue({ presetName: 'Saved' });
  expect((await loadPresetById('saved')).source).toBe('cloud');
  expect(mocks.cloud).toHaveBeenCalledTimes(1);
});

test('corrupt browser data and catalogue/normalization failures never request getPreset', async () => {
  mocks.local.mockRejectedValueOnce(new SyntaxError('Bad local JSON'));
  await expect(loadPresetById('local')).rejects.toThrow('Bad local JSON');
  mocks.local.mockResolvedValueOnce({ presetName: 'Local' });
  mocks.normalize.mockRejectedValueOnce(new Error('Catalogue unavailable'));
  await expect(loadPresetById('local')).rejects.toThrow('Catalogue unavailable');
  expect(mocks.cloud).not.toHaveBeenCalled();
});

test('a genuine API failure is propagated instead of becoming a missing-preset result', async () => {
  mocks.local.mockRejectedValue(Object.assign(new Error('missing'), { code: 'LOCAL_PRESET_NOT_FOUND' }));
  mocks.cloud.mockRejectedValue(new Error('Server unavailable'));
  await expect(loadPresetById('remote')).rejects.toThrow('Server unavailable');
});
