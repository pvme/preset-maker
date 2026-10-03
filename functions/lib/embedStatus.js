const { createHash } = require('node:crypto');
const { STATIC_EMBED_BASE_URL } = require('../config');

const revisionPattern = /^[a-f0-9]{64}$/;
const imagePattern = /^images\/[a-f0-9]{64}\.webp$/;

async function getEmbedStatus(id, layout, preset, fetchResource = fetch) {
  const sourceRevision = createHash('sha256').update(JSON.stringify(preset)).digest('hex');
  const base = new URL(STATIC_EMBED_BASE_URL);
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`;
  const statusUrl = new URL(`${encodeURIComponent(id)}/status.json`, base);
  statusUrl.searchParams.set('check', Date.now());
  const response = await fetchResource(statusUrl, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (response.status === 404) return { state: 'pending' };
  if (!response.ok) throw new Error('Embed publication status unavailable');
  const record = await response.json();
  if (record.current !== true || record.sourceRevision !== sourceRevision || !revisionPattern.test(record.revision)) return { state: 'pending' };
  const image = record.images?.[layout];
  if (!image || !imagePattern.test(image.file)) return { state: 'pending' };
  const urls = [new URL(`${encodeURIComponent(id)}/${layout}/`, base), new URL(image.file, base)];
  const resources = await Promise.all(urls.map(url => {
    url.searchParams.set('v', record.revision);
    return fetchResource(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) });
  }));
  if (resources.some(resource => resource.status === 404)) return { state: 'pending' };
  if (resources.some(resource => !resource.ok)) throw new Error('Embed page or image unavailable');
  return { state: 'ready', revision: record.revision };
}

module.exports = { getEmbedStatus };
