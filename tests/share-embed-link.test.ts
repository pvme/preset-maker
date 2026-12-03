import { afterEach, expect, test, vi } from 'vitest';
import { buildShareEmbedLink, cleanEmbedLinksEnabled } from '../src/utility/share-embed-link';
afterEach(() => vi.unstubAllEnvs());
test('public links omit landscape, preserve portrait and shorten only the public token', () => {
  const revision = 'abcdef012345'.repeat(5) + 'abcd';
  expect(buildShareEmbedLink('id', '7x4', revision)).toBe('https://presets.pvme.io/?id=id&v=abcdef012345');
  expect(buildShareEmbedLink('id', '4x7', revision)).toBe('https://presets.pvme.io/?id=id&layout=4x7&v=abcdef012345');
  expect(revision).toHaveLength(64);
  expect(() => buildShareEmbedLink('id', '7x4', 'not-ready')).toThrow();
});
test('clean copies require explicit acceptance flag and are disabled in isolation', () => {
  vi.stubEnv('VITE_CLEAN_EMBED_URLS', 'false'); expect(cleanEmbedLinksEnabled()).toBe(false);
  vi.stubEnv('VITE_CLEAN_EMBED_URLS', 'true'); expect(cleanEmbedLinksEnabled()).toBe(true);
  vi.stubEnv('VITE_LOCAL_ONLY', 'true'); expect(cleanEmbedLinksEnabled()).toBe(false);
});
