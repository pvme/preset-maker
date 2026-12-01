const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { getEmbedStatus } = require('../lib/embedStatus');
const preset = { presetName: 'Readiness QA', prayers: [{ id: 'soulsplit' }] };
const record = {
  current: true,
  sourceRevision: createHash('sha256').update(JSON.stringify(preset)).digest('hex'),
  revision: 'a'.repeat(64),
  images: { '7x4': { file: `images/${'b'.repeat(64)}.webp` } },
};
const response = (status, body) => ({ status, ok: status === 200, json: async () => body });

test('only a matching revision with a published page and image is ready', async () => {
  const calls = [];
  const fetchResource = async (url, options) => { calls.push([url.href, options]); return response(200, record); };
  assert.deepEqual(await getEmbedStatus('qa', '7x4', preset, fetchResource), { state: 'ready', revision: record.revision });
  assert.equal(calls.length, 3);
  assert.match(calls[1][0], /qa\/7x4\/\?v=/);
  assert.match(calls[2][0], /images\/[b]{64}\.webp/);
  assert.equal(calls[1][1].method, 'HEAD');
});

test('missing, stale, unrendered and wrong-layout previews stay pending', async () => {
  const records = [null, { ...record, current: false }, { ...record, sourceRevision: 'old' }, { ...record, images: {} }, { ...record, revision: null }];
  for (const published of records) {
    const fetchResource = async () => response(published ? 200 : 404, published);
    assert.deepEqual(await getEmbedStatus('qa', '7x4', preset, fetchResource), { state: 'pending' });
  }
  assert.deepEqual(await getEmbedStatus('qa', '4x7', preset, async () => response(200, record)), { state: 'pending' });
});

test('an inaccessible page or image prevents readiness', async () => {
  for (const missing of ['qa/7x4/', 'images/']) {
    assert.deepEqual(await getEmbedStatus('qa', '7x4', preset, async url => response(url.pathname.includes(missing) ? 404 : 200, record)), { state: 'pending' });
  }
  await assert.rejects(getEmbedStatus('qa', '7x4', preset, async () => response(503)), /unavailable/);
});
