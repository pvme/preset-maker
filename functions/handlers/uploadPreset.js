// functions/handlers/uploadPreset.js

const admin = require("firebase-admin");
const { getImageUrl } = require("../lib/getImageUrl");
const {
  ensurePresetId,
  upsertJsonFile,
  getFileContent,
  getFileSha,
} = require("../lib/github");
const { getTrustedUsers } = require("../lib/getTrustedUsers");
const { normalizePresetToV2 } = require("../lib/normalizePreset");

// Only public origins go here
const ALLOWED_ORIGINS = ["https://pvme.io", "https://rsnx222.github.io"];

/* -----------------------------
   Handler
------------------------------ */

async function uploadPresetHandler(req, res) {
  const origin = req.get("origin");
  const allowOrigin = await resolveAllowedOrigin(origin, req);

  if (req.method === "OPTIONS") {
    return handlePreflight(req, res, allowOrigin);
  }

  if (!allowOrigin) {
    res.set("Access-Control-Allow-Origin", "null");
    return res.status(403).send("Forbidden");
  }

  res.set("Access-Control-Allow-Origin", allowOrigin);

  try {
    const body = typeof req.body === "object" ? req.body : JSON.parse(req.body);

    const rawId = req.query.id;
    const presetId = ensurePresetId(rawId);
    const filePath = `presets/${presetId}.json`;
    const existingSha = await getFileSha(filePath);

    const isUpdateIntent = Boolean(existingSha);

    let commitAuthor;

    if (isUpdateIntent) {
      const authHeader = req.get("Authorization") || "";
      const token = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : null;

      if (!token) {
        return res.status(401).send("Auth required to update preset");
      }

      let decoded;
      try {
        decoded = await admin.auth().verifyIdToken(token);
      } catch {
        return res.status(401).send("Invalid auth token");
      }

      const trusted = await getTrustedUsers();
      const trustedUsernames = trusted.map((user) => user.toLowerCase());
      const username = typeof decoded.username === "string"
        ? decoded.username.trim()
        : "";

      if (!trustedUsernames.includes(username.toLowerCase())) {
        return res.status(403).send("Not allowed to update cloud presets");
      }

      commitAuthor = {
        name: username,
        email: `${decoded.uid}+${username}@users.noreply.github.com`,
      };
    }

    const v2Preset = normalizePresetToV2(body);
    const commitMessage = isUpdateIntent
      ? `Update preset ${presetId}`
      : `Create preset ${presetId}`;

    await upsertJsonFile(filePath, v2Preset, presetId, {
      message: commitMessage,
      author: commitAuthor,
    });

    // Update preset index
    const indexPath = "presets/preset-index.json";
    let index = [];

    try {
      const indexContent = await getFileContent(indexPath);
      index = JSON.parse(indexContent).filter((p) => p.presetId !== presetId);
    } catch {}

    index.push({ presetId, presetName: v2Preset.presetName });
    await upsertJsonFile(indexPath, index, "preset-index", {
      message: "Update preset index",
      author: commitAuthor,
    });

    return res.status(200).send({
      id: presetId,
      imageUrl: getImageUrl(presetId),
      created: !isUpdateIntent,
    });
  } catch (err) {
    console.error("uploadPreset error", err);
    return res.status(500).send(err.toString());
  }
}

/* -----------------------------
   CORS helpers
------------------------------ */

async function resolveAllowedOrigin(origin, req) {
  if (!origin) return null;

  if (ALLOWED_ORIGINS.includes(origin)) return origin;

  if (origin === "http://localhost:3000") {
    return origin;
  }

  return null;
}

function handlePreflight(req, res, allowOrigin) {
  if (!allowOrigin) return res.status(403).send("Forbidden");

  res.set("Access-Control-Allow-Origin", allowOrigin);
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.set(
    "Access-Control-Allow-Headers",
    req.get("Access-Control-Request-Headers") || "Content-Type, Authorization",
  );
  return res.status(204).send("");
}

module.exports = { uploadPresetHandler };
