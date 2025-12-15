// functions/handlers/uploadPreset.js

const admin = require('firebase-admin');
const { getImageUrl } = require('../lib/getImageUrl');
const {
  ensurePresetId,
  upsertJsonFile,
  getFileContent
} = require('../lib/github');
const { getSecret } = require('../lib/secrets');
const { getTrustedUsers } = require('../lib/getTrustedUsers');

// Only public origins go here
const ALLOWED_ORIGINS = ['https://pvme.io', 'https://rsnx222.github.io'];

/* -----------------------------
   Normalisation helpers
------------------------------ */

function normaliseSlot(slot) {
  if (!slot) return null;
  if (typeof slot === 'object') {
    if (slot.id) return { id: slot.id };
    if (slot.label) return { id: slot.label };
  }
  return { id: '' };
}

function normaliseSlotArray(arr, size) {
  if (!Array.isArray(arr)) return Array(size).fill(null);
  return arr.slice(0, size).map(normaliseSlot);
}

function normaliseRelicOrFamiliar(entry) {
  if (!entry) return null;
  if (entry.id) return { id: entry.id };
  if (entry.label) return { id: entry.label };
  return { id: '' };
}

function normaliseBreakdown(breakdown) {
  if (!Array.isArray(breakdown)) return [];

  return breakdown
    .filter(b =>
      b &&
      (b.slotType === 'inventory' || b.slotType === 'equipment') &&
      Number.isInteger(b.slotIndex)
    )
    .map(b => ({
      slotType: b.slotType,
      slotIndex: b.slotIndex,
      description: String(b.description ?? '')
    }));
}

function normalisePresetToV2(input) {
  return {
    presetName: input.presetName ?? 'Unnamed preset',
    presetNotes: input.presetNotes ?? '',
    equipmentSlots: normaliseSlotArray(input.equipmentSlots, 14),
    inventorySlots: normaliseSlotArray(input.inventorySlots, 28),
    breakdown: normaliseBreakdown(input.breakdown),
    relics: {
      primaryRelics: (input.relics?.primaryRelics || []).map(normaliseRelicOrFamiliar),
      alternativeRelics: (input.relics?.alternativeRelics || []).map(normaliseRelicOrFamiliar)
    },
    familiars: {
      primaryFamiliars: (input.familiars?.primaryFamiliars || []).map(normaliseRelicOrFamiliar),
      alternativeFamiliars: (input.familiars?.alternativeFamiliars || []).map(normaliseRelicOrFamiliar)
    }
  };
}

/* -----------------------------
   Handler
------------------------------ */

async function uploadPresetHandler(req, res) {
  const origin = req.get('origin');
  const allowOrigin = await resolveAllowedOrigin(origin, req);

  if (req.method === 'OPTIONS') {
    return handlePreflight(req, res, allowOrigin);
  }

  if (!allowOrigin) {
    res.set('Access-Control-Allow-Origin', 'null');
    return res.status(403).send('Forbidden');
  }

  res.set('Access-Control-Allow-Origin', allowOrigin);

  try {
    const body = typeof req.body === 'object' ? req.body : JSON.parse(req.body);

    const rawId = req.query.id;
    const presetId = ensurePresetId(rawId);
    const filePath = `presets/${presetId}.json`;

    const isUpdateIntent = Boolean(rawId);

    if (isUpdateIntent) {
      const authHeader = req.get('Authorization') || '';
      const token = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : null;

      if (!token) {
        return res.status(401).send('Auth required to update preset');
      }

      let decoded;
      try {
        decoded = await admin.auth().verifyIdToken(token);
      } catch {
        return res.status(401).send('Invalid auth token');
      }

      const trusted = await getTrustedUsers();
      if (!trusted.includes(decoded.username)) {
        return res.status(403).send('Not allowed to update cloud presets');
      }
    }

    const v2Preset = normalisePresetToV2(body);
    const commitMessage = isUpdateIntent
      ? `Update preset ${presetId}`
      : `Create preset ${presetId}`;

    await upsertJsonFile(filePath, v2Preset, presetId, commitMessage);

    // Update preset index
    const indexPath = 'presets/preset-index.json';
    let index = [];

    try {
      const indexContent = await getFileContent(indexPath);
      index = JSON.parse(indexContent).filter(p => p.presetId !== presetId);
    } catch {}

    index.push({ presetId, presetName: v2Preset.presetName });
    await upsertJsonFile(indexPath, index, 'preset-index');

    return res.status(200).send({
      id: presetId,
      imageUrl: getImageUrl(presetId),
      created: !isUpdateIntent
    });

  } catch (err) {
    console.error('uploadPreset error', err);
    return res.status(500).send(err.toString());
  }
}

/* -----------------------------
   CORS helpers
------------------------------ */

async function resolveAllowedOrigin(origin, req) {
  if (!origin) return null;

  if (ALLOWED_ORIGINS.includes(origin)) return origin;

  if (origin === 'http://localhost:3000') {
    const expected = (await getSecret('VITE-DEV-SECRET'))?.trim();
    const provided = req.get('X-Dev-Secret')?.trim();
    if (expected && provided === expected) {
      return origin;
    }
  }

  return null;
}

function handlePreflight(req, res, allowOrigin) {
  if (!allowOrigin) return res.status(403).send('Forbidden');

  res.set('Access-Control-Allow-Origin', allowOrigin);
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set(
    'Access-Control-Allow-Headers',
    req.get('Access-Control-Request-Headers') || 'Content-Type, Authorization'
  );
  return res.status(204).send('');
}

module.exports = { uploadPresetHandler };
