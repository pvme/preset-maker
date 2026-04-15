// functions/handlers/renderPresetImage.js

const { Storage } = require("@google-cloud/storage");
const { renderAndSaveImage } = require("../lib/render");
const { getFileContent } = require("../lib/github");
const { normalizePresetToV2 } = require("../lib/normalizePreset");
const { BUCKET_NAME } = require("../config");

const storage = new Storage();
const bucket = storage.bucket(BUCKET_NAME);

/**
 * HTTP handler: /renderPresetImage?id=<presetId>&debug=<true|false>
 * Reads the preset JSON from GitHub, re-renders the image, and returns its URL.
 */
async function renderPresetImageHandler(req, res) {
  const id = req.query.id;
  if (!id) {
    return res.status(400).send("Missing preset ID");
  }

  try {
    const content = await getFileContent(`presets/${id}.json`);
    normalizePresetToV2(JSON.parse(content));
  } catch (err) {
    if (err.status === 404) {
      return res.status(404).send("Preset not found");
    }
    console.error(`Error loading preset ${id}:`, err);
    return res.status(500).send(err.toString());
  }

  try {
    await renderAndSaveImage(id, Boolean(req.query.debug));
    const file = bucket.file(`images/${id}.png`);
    const { v4: uuidv4 } = require("uuid");

    await file.setMetadata({
      metadata: {
        firebaseStorageDownloadTokens: uuidv4(),
      },
    });
  } catch (err) {
    console.error(`Error re-rendering preset ${id}:`, err);
    return res.status(500).send(err.message || err.toString());
  }

  const { getImageUrl } = require("../lib/getImageUrl");
  const imageUrl = await getImageUrl(id);
  return res.status(200).json({ imageUrl });
}

module.exports = { renderPresetImageHandler };
