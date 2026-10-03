// functions/handlers/getPreset.js

const { loadPresetSource } = require("../lib/loadPresetSource");
const { getSecret } = require("../lib/secrets");
const { normalizePresetToV2 } = require("../lib/normalizePreset");
const { getEmbedStatus } = require("../lib/embedStatus");

// Only public origins go here
const ALLOWED_ORIGINS = ["https://pvme.io", "https://rsnx222.github.io"];

async function getPresetHandler(req, res) {
  const origin = req.get("origin");
  const allowOrigin = await resolveAllowedOrigin(origin, req);

  if (req.method === "OPTIONS") {
    return handlePreflight(req, res, allowOrigin);
  }

  if (!allowOrigin) {
    console.warn(`Blocked request from disallowed origin: ${origin}`);
    res.set("Access-Control-Allow-Origin", "null");
    return res.status(403).send("Forbidden");
  }

  res.set("Access-Control-Allow-Origin", allowOrigin);

  const id = req.query.id;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/.test(id)) {
    return res.status(400).send("Missing preset ID");
  }

  try {
    const data = await loadPresetSource(id);
    if (req.query.embedStatus !== undefined) {
      const layout = req.query.embedStatus;
      if (layout !== "7x4" && layout !== "4x7") return res.status(400).send("Invalid embed layout");
      res.set("Cache-Control", "no-store");
      return res.json(await getEmbedStatus(id, layout, data));
    }
    const normalised = normalizePresetToV2(data);
    return res.json({ presetId: id, ...normalised });
  } catch (err) {
    console.error("getPreset error", err);
    return res.status(err.status === 404 ? 404 : 500).send(err.toString());
  }
}

async function resolveAllowedOrigin(origin, req) {
  console.log("resolveAllowedOrigin: origin =", origin);

  if (!origin) return "*";

  if (ALLOWED_ORIGINS.includes(origin)) {
    console.log("resolveAllowedOrigin: allowed public origin");
    return origin;
  }

  if (origin === "http://localhost:3000") {
    if (req.method === "OPTIONS") {
      return origin;
    }
    const expectedSecret = await getSecret("VITE-DEV-SECRET");
    const providedSecret = req.get("X-Dev-Secret");
    if (providedSecret === expectedSecret) {
      return origin;
    }
  }

  console.warn(`resolveAllowedOrigin: blocked origin ${origin}`);
  return null;
}

function handlePreflight(req, res, allowOrigin) {
  if (!allowOrigin) {
    return res.status(403).send("Forbidden");
  }

  const requestedHeaders =
    req.get("Access-Control-Request-Headers") || "Content-Type";

  res.set("Access-Control-Allow-Origin", allowOrigin);
  res.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.set("Access-Control-Allow-Headers", requestedHeaders);
  return res.status(204).send("");
}

module.exports = { getPresetHandler };
