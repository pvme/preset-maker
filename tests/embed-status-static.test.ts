import { afterEach, expect, test, vi } from 'vitest';
import { getEmbedStatus, rememberEmbedSource } from '../src/api/embed-status';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const revision = 'a'.repeat(64), source = 'b'.repeat(64), image = `images/${'c'.repeat(64)}.webp`;

test('known saved revision checks only static status, page and image; stale images stay pending', async () => {
  rememberEmbedSource('static-test', source);
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ current: true,
    sourceRevision: source, revision, images: { '4x7': { file: image } } })))
    .mockResolvedValueOnce(new Response(null)).mockResolvedValueOnce(new Response(null));
  vi.stubGlobal('fetch', fetcher);
  expect(await getEmbedStatus('static-test', '4x7')).toEqual({ state: 'ready', revision });
  expect(String(fetcher.mock.calls[0][0])).toBe('https://pvme.io/preset-maker-storage/embeds/static-test/status.json');
  expect(fetcher.mock.calls[1][0]).toBe('https://pvme.io/preset-maker-storage/embeds/static-test/4x7/');
  expect(fetcher.mock.calls[2][0]).toBe(`https://pvme.io/preset-maker-storage/embeds/${image}`);
  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ current: true, sourceRevision: 'old', revision })));
  expect(await getEmbedStatus('static-test', '4x7')).toEqual({ state: 'pending' });
  fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect(await getEmbedStatus('static-test', '4x7')).toEqual({ state: 'pending' });
});

test('ready status alone is insufficient when the page or image is missing', async () => {
  rememberEmbedSource('missing-image', source);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ current: true,
    sourceRevision: source, revision, images: { '7x4': { file: image } } })))
    .mockResolvedValueOnce(new Response(null)).mockResolvedValueOnce(new Response(null, { status: 404 })));
  expect(await getEmbedStatus('missing-image', '7x4')).toEqual({ state: 'pending' });
});

test('explicit pending is normal, while server failures and malformed responses are errors', async () => {
  rememberEmbedSource('pending-test', source);
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ state: 'pending' }), { status: 202 }))
    .mockResolvedValueOnce(new Response('failure', { status: 500 }))
    .mockResolvedValueOnce(new Response('{}'));
  vi.stubGlobal('fetch', fetcher);
  expect(await getEmbedStatus('pending-test', '7x4')).toEqual({ state: 'pending' });
  await expect(getEmbedStatus('pending-test', '7x4')).rejects.toThrow('Embed status unavailable');
  await expect(getEmbedStatus('pending-test', '7x4')).rejects.toThrow('Invalid embed status');
});

test('a missing isolated source is not disguised as pending publication', async () => {
  vi.stubEnv('VITE_LOCAL_ONLY', 'true'); rememberEmbedSource('missing-source', source);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'LOCAL_PRESET_NOT_FOUND' }), { status: 404 })));
  await expect(getEmbedStatus('missing-source', '7x4')).rejects.toThrow('isolated local store');
});

test('owned immutable image URLs are checked and terminal publication failures are actionable', async () => {
  rememberEmbedSource('owned-test', source);
  const ownedImage = `images/owned-test/${'c'.repeat(64)}.webp`;
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ current: true, sourceRevision: source, revision,
    images: { '7x4': { file: ownedImage } } })).mockResolvedValueOnce(new Response(null)).mockResolvedValueOnce(new Response(null));
  vi.stubGlobal('fetch', fetcher);
  expect(await getEmbedStatus('owned-test', '7x4')).toEqual({ state: 'ready', revision });
  expect(fetcher.mock.calls[2][0]).toContain(ownedImage);
  fetcher.mockResolvedValueOnce(Response.json({ state: 'failed', error: 'Render failed; re-save to retry.' }, { status: 503 }));
  await expect(getEmbedStatus('owned-test', '7x4')).rejects.toThrow('re-save to retry');
});
