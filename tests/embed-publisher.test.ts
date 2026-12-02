import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });
const pages = 'https://pvme.io/preset-maker-storage/embeds/';
const gcp = 'https://storage.googleapis.com/test-bucket/embeds/';

test('legacy Pages config is compatible; runtime switching refreshes the selected URL', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ publisher: 'pages' }))
    .mockResolvedValueOnce(Response.json({ publisher: 'gcp', embedBaseUrl: gcp, pagesEmbedBaseUrl: pages }))
    .mockResolvedValueOnce(Response.json({ publisher: 'pages', embedBaseUrl: pages }));
  vi.stubGlobal('fetch', fetcher);
  const { getEmbedPublisher } = await import('../src/api/embed-publisher');
  expect((await getEmbedPublisher()).embedBaseUrl).toBe(pages);
  await getEmbedPublisher(); expect(fetcher).toHaveBeenCalledTimes(1);
  expect((await getEmbedPublisher(true)).embedBaseUrl).toBe(gcp);
  expect((await getEmbedPublisher(true)).embedBaseUrl).toBe(pages);
});

test('only missing config falls back to Pages; invalid URLs and service errors fail visibly', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ publisher: 'gcp', embedBaseUrl: 'https://host/embeds/?secret=bad' }));
  vi.stubGlobal('fetch', fetcher);
  const { getEmbedPublisher } = await import('../src/api/embed-publisher');
  expect((await getEmbedPublisher()).embedBaseUrl).toBe(pages);
  await expect(getEmbedPublisher(true)).rejects.toThrow('configuration unavailable');
  await expect(getEmbedPublisher(true)).rejects.toThrow('Invalid publisher URL');
});

test('isolated local development never fetches production configuration', async () => {
  vi.stubEnv('VITE_LOCAL_ONLY', 'true');
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  const { getEmbedPublisher } = await import('../src/api/embed-publisher');
  expect((await getEmbedPublisher()).publisher).toBe('filesystem');
  expect(fetcher).not.toHaveBeenCalled();
});
