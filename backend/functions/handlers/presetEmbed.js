// functions/functions/presetEmbed.js

const { STATIC_EMBED_BASE_URL } = require("../config");

/**
 * HTTP handler: /embedPreset?id=<presetId>
 * Serves OG metadata to bots and redirects human users to the app.
 */
async function presetEmbedHandler(req, res) {
  const id = req.query.id;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/.test(id)) {
    console.warn("Request missing preset ID");
    return res.status(400).send("Missing or invalid preset ID");
  }

  // Rendering and crawler-ready OG markup now live in preset-maker-storage.
  // A normal HTTP redirect retains the long-lived presets.pvme.io?id= URL.
  const target = new URL(STATIC_EMBED_BASE_URL);
  target.pathname = `${target.pathname.replace(/\/+$/, "")}/${encodeURIComponent(id)}/`;
  return res.redirect(302, target.href);

  console.log(`Received embed request for ID: ${id}`);

  // -------------------------------------------------------
  // USER-AGENT DETECTION
  // -------------------------------------------------------
  const ua = (req.get("user-agent") || "").toLowerCase();

  // Bots that should receive OG metadata
  const botKeywords = [
    "discord",
    "twitterbot",
    "slackbot",
    "facebook",
    "whatsapp",
    "linkedin",
    "reddit",
    "telegram",
    "bot",
  ];

  const isKnownBot = botKeywords.some((k) => ua.includes(k));

  // Human browsers typically include "mozilla" and no bot keywords
  const isHumanBrowser = ua.includes("mozilla") && !isKnownBot;

  // -------------------------------------------------------
  // HUMAN USERS → REDIRECT BEFORE ANY WORK
  // -------------------------------------------------------
  if (isHumanBrowser) {
    const isDev = process.env.NODE_ENV === "development";
    const clientRoot = isDev ? DEV_CLIENT_URL : WEB_CLIENT_URL;
    return res.redirect(302, `${clientRoot}/#/${id}`);
  }

  // -------------------------------------------------------
  // BOT MODE — Return full OG metadata HTML
  // -------------------------------------------------------

  let data, img;
  try {
    data = await loadPresetSource(id);
    console.log(`Parsed preset data:`, data);

    img = await getImageUrl(id);
    console.log(`Generated image URL: ${img}`);
  } catch (err) {
    if (err.status === 404) {
      console.warn(`Preset not found for ID: ${id}`);
      return res.status(404).send("Preset not found");
    }
    console.error("presetEmbed error:", err);
    return res.status(500).send("Error loading preset");
  }

  const title = `PvME Preset: ${data.presetName || id}`;
  const v = Date.now();

  const isDev = process.env.NODE_ENV === "development";
  const clientRoot = isDev ? DEV_CLIENT_URL : WEB_CLIENT_URL;
  const url = `${clientRoot}/#/${id}`;

  const html = `<!doctype html>
<html>
  <head>
    <meta property="og:title"       content="${title}" />
    <meta property="og:description" content="Click the link above to view preset and notes" />
    <meta property="og:image"       content="${img}?v=${v}" />
    <meta property="og:url"         content="${url}" />
    <meta property="og:type"        content="website" />
    <meta name="twitter:card"       content="summary_large_image" />
    <meta http-equiv="refresh"      content="0;url=${url}" />
  </head>
  <body>Redirecting…</body>
</html>`;

  console.log(`Responding with embed HTML for ID: ${id}`);

  res.setHeader("Content-Type", "text/html");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  return res.status(200).send(html);
}

module.exports = { presetEmbedHandler };
