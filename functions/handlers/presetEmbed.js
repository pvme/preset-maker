// functions/functions/presetEmbed.js

const { getFileContent } = require('../lib/github');
const {
  WEB_CLIENT_URL,
  DEV_CLIENT_URL,
  EMBED_CACHE_SECONDS
} = require('../config');
const { getImageUrl } = require('../lib/getImageUrl');

/**
 * HTTP handler: /embedPreset?id=<presetId>
 * Reads the preset JSON from GitHub, constructs OG meta tags, and redirects.
 */
async function presetEmbedHandler(req, res) {
  const id = req.query.id;
  if (!id) {
    console.warn('Request missing preset ID');
    return res.status(400).send('Missing preset ID');
  }

  console.log(`Received embed request for ID: ${id}`);

  let data, img;
  try {
    const json = await getFileContent(`presets/${id}.json`);
    console.log(`Successfully fetched preset JSON for ID: ${id}`);
    data = JSON.parse(json);
    console.log(`Parsed preset data:`, data);

    img = await getImageUrl(id);
    console.log(`Generated image URL: ${img}`);
  } catch (err) {
    if (err.status === 404) {
      console.warn(`Preset not found for ID: ${id}`);
      return res.status(404).send('Preset not found');
    }
    console.error('presetEmbed error:', err);
    return res.status(500).send('Error loading preset');
  }

  const title = `PVME Preset: ${data.presetName || id}`;
  const desc  = `View my PVME preset: ${data.presetName || id}`;
  const v     = Date.now();

  const isDev = process.env.NODE_ENV === 'development';
  const clientRoot = isDev ? DEV_CLIENT_URL : WEB_CLIENT_URL;
  const url = `${clientRoot}/#/${id}`;

  const html = `<!doctype html>
<html>
  <head>
    <meta property="og:title"       content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:image"       content="${img}?v=${v}" />
    <meta property="og:url"         content="${url}" />
    <meta property="og:type"        content="website" />
    <meta name="twitter:card"       content="summary_large_image" />
    <meta http-equiv="refresh"      content="0;url=${url}" />
  </head>
  <body>Redirecting…</body>
</html>`;

  console.log(`Responding with embed HTML for ID: ${id}`);

  res.setHeader('Content-Type', 'text/html');
  res.setHeader('Cache-Control', `public, max-age=${EMBED_CACHE_SECONDS}`);
  return res.status(200).send(html);
}

module.exports = { presetEmbedHandler };
