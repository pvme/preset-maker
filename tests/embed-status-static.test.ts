import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getEmbedStatus, rememberEmbedSource } from '../src/api/embed-status';
import { getEmbedPublisher } from '../src/api/embed-publisher';

vi.mock('../src/api/embed-publisher', () => ({ getEmbedPublisher: vi.fn() }));
const pages = 'https://pvme.io/preset-maker-storage/embeds/';
const gcp = 'https://storage.googleapis.com/test-bucket/embeds/';
beforeEach(() => { vi.mocked(getEmbedPublisher).mockResolvedValue({ publisher: 'pages', embedBaseUrl: pages, pagesEmbedBaseUrl: pages }); });

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const revision = 'a'.repeat(64), source = 'b'.repeat(64), image = `images/${'c'.repeat(64)}.webp`;

test('known saved revision checks only static status, page and image; stale images stay pending', async () => {
  rememberEmbedSource('static-test', source);
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ current: true,
    sourceRevision: source, revision, images: { '4x7': { file: image } } })))
    .mockResolvedValueOnce(new Response(null)).mockResolvedValueOnce(new Response(null));
  vi.stubGlobal('fetch', fetcher);
  expect(await getEmbedStatus('static-test', '4x7')).toEqual({ state: 'ready', revision, url: `${pages}static-test/4x7/` });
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
  expect(await getEmbedStatus('owned-test', '7x4')).toEqual({ state: 'ready', revision, url: `${pages}owned-test/7x4/` });
  expect(fetcher.mock.calls[2][0]).toContain(ownedImage);
  fetcher.mockResolvedValueOnce(Response.json({ state: 'failed', error: 'Render failed; re-save to retry.' }, { status: 503 }));
  await expect(getEmbedStatus('owned-test', '7x4')).rejects.toThrow('re-save to retry');
});

test('direct GCP layouts use public objects and switching back selects Pages', async () => {
  rememberEmbedSource('direct', source);
  vi.mocked(getEmbedPublisher).mockResolvedValue({ publisher: 'gcp', embedBaseUrl: gcp, pagesEmbedBaseUrl: pages });
  const fetcher = vi.fn(async (url: string | URL) => String(url).includes('/states/')
    ? new Response(null, { status: 404 }) : Response.json({ current: true, sourceRevision: source, revision,
      images: { '7x4': { file: image }, '4x7': { file: image } } }));
  vi.stubGlobal('fetch', fetcher);
  for (const layout of ['7x4', '4x7'] as const) {
    expect(await getEmbedStatus('direct', layout)).toEqual({ state: 'ready', revision, url: `${gcp}direct/${layout}/` });
  }
  expect(fetcher.mock.calls.every(([url]) => String(url).startsWith(gcp))).toBe(true);
  expect(fetcher.mock.calls.some(([url]) => String(url).includes('/states/'))).toBe(false);
  vi.mocked(getEmbedPublisher).mockResolvedValue({ publisher: 'pages', embedBaseUrl: pages, pagesEmbedBaseUrl: pages });
  expect((await getEmbedStatus('direct', '7x4', undefined, true)).url).toBe(`${pages}direct/7x4/`);
  expect(getEmbedPublisher).toHaveBeenLastCalledWith(true);
});

test('untouched presets and GCP failures can use matching Pages; stale Pages never become ready', async () => {
  rememberEmbedSource('fallback', source);
  vi.mocked(getEmbedPublisher).mockResolvedValue({ publisher: 'gcp', embedBaseUrl: gcp, pagesEmbedBaseUrl: pages });
  let failure = false, stale = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
    if (String(url).startsWith(gcp)) {
      if (!failure) return new Response(null, { status: 404 });
      throw new Error('GCS unreachable');
    }
    return Response.json({ current: true, sourceRevision: stale ? 'old' : source, revision, images: { '7x4': { file: image } } });
  }));
  expect((await getEmbedStatus('fallback', '7x4')).url).toBe(`${pages}fallback/7x4/`);
  failure = true;
  expect((await getEmbedStatus('fallback', '7x4')).url).toBe(`${pages}fallback/7x4/`);
  failure = false; stale = true;
  expect(await getEmbedStatus('fallback', '7x4')).toEqual({ state: 'pending' });
  failure = true;
  await expect(getEmbedStatus('fallback', '7x4')).rejects.toThrow('GCS unreachable');
});

test('direct pending and terminal states refer to the saved revision', async () => {
  rememberEmbedSource('state', source);
  vi.mocked(getEmbedPublisher).mockResolvedValue({ publisher: 'gcp', embedBaseUrl: gcp, pagesEmbedBaseUrl: pages });
  let state = 'pending';
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => String(url).includes('/states/')
    ? Response.json({ state, sourceRevision: source, deadlineAt: Date.now() + 60000, error: 'Render failed; re-save to retry.' })
    : new Response(null, { status: 404 })));
  expect(await getEmbedStatus('state', '7x4')).toEqual({ state: 'pending' });
  state = 'failed';
  await expect(getEmbedStatus('state', '7x4')).rejects.toThrow('re-save to retry');
});
