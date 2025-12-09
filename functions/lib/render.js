// functions/lib/render.js

let DEBUG_ICON_LOOKUP = false; // debugging toggle

const path = require('path');
const { createCanvas, loadImage } = require('canvas');
const { Storage } = require('@google-cloud/storage');
const { getFileContent } = require('./github');
const { drawCentered, drawFitted, queueSection } = require('./canvas');
const { BUCKET_NAME } = require('../config');

const storage = new Storage();
const bucket = storage.bucket(BUCKET_NAME);

// -----------------------------------------------------
//  HELPERS
// -----------------------------------------------------

async function rawGithubGetRequest(url) {
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok)
        throw new Error(await res.text());
    return res;
}

async function rawGithubJSONRequest(url) {
    const res = await rawGithubGetRequest(url);
    return await res.json();
}


// -----------------------------------------------------
//  ICON SYSTEM
// -----------------------------------------------------

const FALLBACK_ICON = "https://img.pvme.io/images/xIoe7kR.png";

const EMOJI_MAP_URL =
  "https://raw.githubusercontent.com/pvme/pvme-settings/master/emojis/emojis.json";

const SORTED_ITEMS_URL =
  "https://raw.githubusercontent.com/pvme/preset-maker/master/src/data/sorted_items.json";

const SORTED_FAMILIARS_URL =
  "https://raw.githubusercontent.com/pvme/preset-maker/master/src/data/sorted_familiars.json";

const SORTED_RELICS_URL =
  "https://raw.githubusercontent.com/pvme/preset-maker/master/src/data/sorted_relics.json";

let ICON_LOOKUP = null;
let ITEM_LOOKUP = null;
let FAM_LOOKUP = null;
let RELIC_LOOKUP = null;

// Image cache for loadImage()
const IMAGE_CACHE = new Map();

async function tryLoad(url) {
    if (IMAGE_CACHE.has(url)) return IMAGE_CACHE.get(url); // may be null

    try {
        const img = await loadImage(url);
        IMAGE_CACHE.set(url, img);
        return img;
    } catch {
        IMAGE_CACHE.set(url, null);
        return null;
    }
}

// ----------------------
// Load emoji id → label
// ----------------------
async function loadIconMap() {
    if (ICON_LOOKUP) return ICON_LOOKUP;

    const json = await rawGithubJSONRequest(EMOJI_MAP_URL);
    const map = {};

    for (const category of json.categories) {
        for (const emoji of category.emojis) {
            const id = emoji.emoji_id;

            map[emoji.emoji_name.toLowerCase()] = id;

            if (emoji.aliases) {
                for (const alias of emoji.aliases) {
                    map[alias.toLowerCase()] = id;
                }
            }
        }
    }

    ICON_LOOKUP = map;
    return map;
}

// ----------------------
// Load fallback item maps
// ----------------------
async function loadSortedItems() {
    if (ITEM_LOOKUP) return ITEM_LOOKUP;
    const arr = await rawGithubJSONRequest(SORTED_ITEMS_URL);
    const lookup = {};
    for (const it of arr) {
        if (it.label && it.image) lookup[it.label.toLowerCase()] = it.image;
    }
    ITEM_LOOKUP = lookup;
    return lookup;
}

async function loadSortedFamiliars() {
    if (FAM_LOOKUP) return FAM_LOOKUP;
    const arr = await rawGithubJSONRequest(SORTED_FAMILIARS_URL);
    const lookup = {};
    for (const it of arr) {
        if (it.label && it.image) lookup[it.label.toLowerCase()] = it.image;
    }
    FAM_LOOKUP = lookup;
    return lookup;
}

async function loadSortedRelics() {
    if (RELIC_LOOKUP) return RELIC_LOOKUP;
    const arr = await rawGithubJSONRequest(SORTED_RELICS_URL);
    const lookup = {};
    for (const it of arr) {
        if (it.label && it.image) lookup[it.label.toLowerCase()] = it.image;
    }
    RELIC_LOOKUP = lookup;
    return lookup;
}

// -----------------------------------------------------
//  RESOLVE ICON BY 5-STEP PRIORITY
// -----------------------------------------------------
async function resolveSlotIcon(slot, iconMap, slotType) {
    if (!slot) return null;

    const rawLabel = slot.label || slot.name || "";
    const label = rawLabel.trim().toLowerCase();

    // 1) Search by slotType
    if (slotType === "inventory" || slotType === "equipment") {
        const items = await loadSortedItems();
        if (items[label]) {
            if (DEBUG_ICON_LOOKUP) console.log(`[ICON] ${label} found in sorted_items.json`);
            return { ...slot, image: items[label] };
        }
    }

    if (slotType === "familiar") {
        const fams = await loadSortedFamiliars();
        if (fams[label]) {
            if (DEBUG_ICON_LOOKUP) console.log(`[ICON] ${label} found in sorted_familiars.json`);
            return { ...slot, image: fams[label] };
        }
    }

    if (slotType === "relic") {
        const relics = await loadSortedRelics();
        if (relics[label]) {
            if (DEBUG_ICON_LOOKUP) console.log(`[ICON] ${label} found in sorted_relics.json`);
            return { ...slot, image: relics[label] };
        }
    }

    // 2) Fallback to CDN lookup
    const emojiId = iconMap[label];
    if (emojiId) {
        const discordUrl = `https://cdn.discordapp.com/emojis/${emojiId}.png`;
        const pvmeUrl = `https://img.pvme.io/images/${emojiId}.png`;

        const imgDiscord = await tryLoad(discordUrl);
        if (imgDiscord) {
            if (DEBUG_ICON_LOOKUP) console.log(`[ICON] Found ${label} at Discord emoji CDN`);
            return { ...slot, image: discordUrl };
        }

        const imgPvme = await tryLoad(pvmeUrl);
        if (imgPvme) {
            if (DEBUG_ICON_LOOKUP) console.log(`[ICON] Found ${label} at PVME.io`);
            return { ...slot, image: pvmeUrl };
        }

        if (DEBUG_ICON_LOOKUP)
            console.log(`[ICON] ${label} → emoji found but both CDNs failed`);
    }

    // 5) fallback 404
    if (DEBUG_ICON_LOOKUP) console.log(`[ICON] ${label} → No match found :(`);

    return { ...slot, image: FALLBACK_ICON };
}

async function resolveArrayIconSlots(arr, iconMap, slotType) {
  if (!arr) return [];

  const results = [];

  for (const slot of arr) {
    // Treat empty objects as null BEFORE icon resolution
    if (
      !slot ||
      (
        (!slot.label || !slot.label.trim()) &&
        (!slot.name || !slot.name.trim())
      )
    ) {
      results.push(null);
      continue;
    }

    // Otherwise resolve icon normally
    results.push(await resolveSlotIcon(slot, iconMap, slotType));
  }

  return results;
}

// -----------------------------------------------------
//  MAIN RENDER FUNCTION
// -----------------------------------------------------

async function renderAndSaveImage(id, debug = false) {
  DEBUG_ICON_LOOKUP = debug;

  // -----------------------------------------------------
  // 1) Fetch preset JSON
  // -----------------------------------------------------
  const presetJson = await getFileContent(`presets/${id}.json`);
  const preset = JSON.parse(presetJson);

  // -----------------------------------------------------
  // 2) Load icon map
  // -----------------------------------------------------
  const iconMap = await loadIconMap();

  // -----------------------------------------------------
  // 3) Inject resolved icons into all slots
  // -----------------------------------------------------
  preset.inventorySlots = await resolveArrayIconSlots(preset.inventorySlots, iconMap, "inventory");
  preset.equipmentSlots = await resolveArrayIconSlots(preset.equipmentSlots, iconMap, "equipment");

  preset.relics.primaryRelics =
    await resolveArrayIconSlots(preset.relics.primaryRelics, iconMap, "relic");
  preset.relics.alternativeRelics =
    await resolveArrayIconSlots(preset.relics.alternativeRelics, iconMap, "relic");

  preset.familiars.primaryFamiliars =
    await resolveArrayIconSlots(preset.familiars.primaryFamiliars, iconMap, "familiar");
  preset.familiars.alternativeFamiliars =
    await resolveArrayIconSlots(preset.familiars.alternativeFamiliars, iconMap, "familiar");

  // -----------------------------------------------------
  // 4) Load background assets
  // -----------------------------------------------------
  const [bgInvEq, bgMain, slotBg] = await Promise.all([
    loadLocal('bgInventAndEquipment.png'),
    loadLocal('bgMain.png'),
    loadLocal('bg.png'),
  ]);

  // -----------------------------------------------------
  // 5) Layout config
  // -----------------------------------------------------
  const gutter = 15;
  const totalWidth = 510 + gutter * 2;
  const headerHeight = 50;
  const bottomColWidth = (totalWidth - 3 * gutter) / 2;

  const inventory = {
    cols: 7, rows: 4, w: 36, h: 32,
    sx: gutter + 10, sy: headerHeight + 8, gx: 7, gy: 4
  };

  const equipment = {
    cols: 4, rows: 4, w: 32, h: 32,
    sx: 345, sy: headerHeight + 8, gx: 14, gy: 6
  };

  const relics = {
    cols: 1, rows: 3, w: bottomColWidth, h: 32,
    sx: gutter, sy: headerHeight + bgInvEq.height + gutter, gx: 0, gy: 10
  };

  const familiars = {
    cols: 1, rows: 1, w: bottomColWidth, h: 32,
    sx: gutter + bottomColWidth + gutter, sy: relics.sy, gx: 0, gy: 10
  };

  // -----------------------------------------------------
  // 6) Compute dynamic canvas height
  // -----------------------------------------------------
  const invBottom =
    inventory.sy + inventory.h * inventory.rows + inventory.gy * (inventory.rows - 1);

  const eqBottom =
    equipment.sy + equipment.h * equipment.rows + equipment.gy * (equipment.rows - 1);

  const altRelics = (preset.relics.alternativeRelics || [])
    .filter(s => s && (s.label || s.image));

  const filledPrimaryCount = (preset.relics.primaryRelics || [])
    .filter(s => s && (s.label || s.image)).length;

  const emptyPrimaryCount = relics.rows - filledPrimaryCount;

  const relicsPrimBottom =
    relics.sy + relics.h * relics.rows + relics.gy * (relics.rows - 1);

  const relicsAltBottom = altRelics.length
    ? (relicsPrimBottom + 30 + gutter
      - emptyPrimaryCount * (relics.h + relics.gy)
      + altRelics.length * (relics.h + relics.gy))
    : relicsPrimBottom;

  const altFam = (preset.familiars.alternativeFamiliars || [])
    .filter(s => s && (s.label || s.image));

  const famPrimBottom =
    familiars.sy + familiars.h * familiars.rows + familiars.gy * (familiars.rows - 1);

  const filledPrimaryFamCount = (preset.familiars.primaryFamiliars || [])
    .filter(s => s && (s.label || s.image)).length;

  const famAltBottom = altFam.length
    ? (famPrimBottom + 30 + gutter
      - filledPrimaryFamCount * (familiars.h + familiars.gy)
      + altFam.length * (familiars.h + familiars.gy))
    : famPrimBottom;

  const contentBottom = Math.max(invBottom, eqBottom, relicsAltBottom, famAltBottom);

  const canvas = createCanvas(totalWidth, contentBottom + gutter);
  const ctx = canvas.getContext('2d');

  // -----------------------------------------------------
  // 7) Draw backgrounds & header
  // -----------------------------------------------------
  for (let y = 0; y < canvas.height; y += bgMain.height)
    ctx.drawImage(bgMain, 0, y);

  ctx.drawImage(bgInvEq, gutter, headerHeight, bgInvEq.width, bgInvEq.height);

  ctx.font = '800 18px Roboto, Arial, sans-serif';
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(preset.presetName, totalWidth / 2, headerHeight / 2);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // -----------------------------------------------------
  // 8) Draw inventory
  // -----------------------------------------------------
  const invTasks = queueSection(
    preset.inventorySlots,
    inventory.cols, inventory.w, inventory.h,
    inventory.sx, inventory.sy, inventory.gx, inventory.gy
  );
  (await Promise.all(invTasks))
    .forEach(t => t && drawCentered(ctx, t.img, t.x, t.y, t.w, t.h));

  // -----------------------------------------------------
  // 9) Draw equipment
  // -----------------------------------------------------
  const eqTasks = queueSection(
    preset.equipmentSlots,
    equipment.cols, equipment.w, equipment.h,
    equipment.sx, equipment.sy, equipment.gx, equipment.gy
  );
  (await Promise.all(eqTasks))
    .forEach(t => {
      if (!t) return;
      ctx.drawImage(slotBg, t.x, t.y, t.w, t.h);
      drawCentered(ctx, t.img, t.x, t.y, t.w, t.h);
    });

  // -----------------------------------------------------
  // 10) Primary relics
  // -----------------------------------------------------
  const isFilled = (s) => {
      if (!s) return false;

      const hasLabel = typeof s.label === "string" && s.label.trim() !== "";
      const hasName  = typeof s.name === "string" && s.name.trim() !== "";

      return hasLabel || hasName;
  };

  const primaryRelics = (preset.relics.primaryRelics || []).filter(isFilled);
  const relicTasks = queueSection(
    primaryRelics,
    1, relics.w, relics.h,
    relics.sx, relics.sy, relics.gx, relics.gy
  );

  (await Promise.all(relicTasks)).forEach((t, i) => {
    if (!t) return;
    ctx.strokeStyle = '#485968';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(t.x, t.y, t.w, t.h);

    drawFitted(ctx, t.img, t.x + 4, t.y + 4, 24, 24);

    const slot = primaryRelics[i];
    ctx.fillStyle = 'white';
    ctx.font = '700 14px Roboto, Arial, sans-serif';
    ctx.fillText(slot.name || slot.label, t.x + 36, t.y + t.h / 2 + 5);
  });

  // -----------------------------------------------------
  // 11) Alternative relics
  // -----------------------------------------------------
  if (altRelics.length) {
    const totalPrimarySlots = (preset.relics.primaryRelics || []).length;
    const emptySlots = totalPrimarySlots - filledPrimaryCount;

    const originalOffset = 37;
    const liftAmount = emptySlots * (relics.h + relics.gy);

    const altY = relicsPrimBottom + originalOffset - liftAmount;
    const altX = gutter + bottomColWidth / 2;

    ctx.textAlign = 'center';
    ctx.font = '400 14px Roboto, Arial, sans-serif';
    ctx.fillStyle = 'white';
    ctx.fillText('Alternatives', altX, altY);

    ctx.textAlign = 'left';

    const altTasks = queueSection(
      altRelics,
      1, relics.w, relics.h,
      relics.sx, altY + 15,
      relics.gx, relics.gy
    );

    (await Promise.all(altTasks)).forEach((t, i) => {
      if (!t) return;
      ctx.strokeStyle = '#485968';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(t.x, t.y, t.w, t.h);
      drawFitted(ctx, t.img, t.x + 4, t.y + 4, 24, 24);

      const slot = altRelics[i];
      ctx.fillStyle = 'white';
      ctx.font = '700 14px Roboto, Arial, sans-serif';
      ctx.fillText(slot.name || slot.label, t.x + 36, t.y + t.h / 2 + 5);
    });
  }

  // -----------------------------------------------------
  // 12) Primary familiars
  // -----------------------------------------------------
  const primaryFams = (preset.familiars.primaryFamiliars || []).filter(isFilled);
  const famTasks = queueSection(
    primaryFams,
    1, familiars.w, familiars.h,
    familiars.sx, familiars.sy, familiars.gx, familiars.gy
  );

  (await Promise.all(famTasks)).forEach((t, i) => {
    if (!t) return;
    ctx.strokeStyle = '#485968';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(t.x, t.y, t.w, t.h);
    drawFitted(ctx, t.img, t.x + 4, t.y + 4, 24, 24);
    const slot = primaryFams[i];
    ctx.fillStyle = 'white';
    ctx.font = '700 14px Roboto, Arial, sans-serif';
    ctx.fillText(slot.name || slot.label, t.x + 36, t.y + t.h / 2 + 5);
  });

  // -----------------------------------------------------
  // 13) Alternative familiars
  // -----------------------------------------------------
  if (altFam.length) {
    const originalOffset = 37;
    const emptyFamSlots =
      (preset.familiars.primaryFamiliars || []).length - primaryFams.length;

    const liftFam = emptyFamSlots * (familiars.h + familiars.gy);

    const altFY = famPrimBottom + originalOffset - liftFam;
    const altFX = gutter * 2 + bottomColWidth + bottomColWidth / 2;

    ctx.textAlign = 'center';
    ctx.font = '400 14px Roboto, Arial, sans-serif';
    ctx.fillStyle = 'white';
    ctx.fillText('Alternatives', altFX, altFY);

    ctx.textAlign = 'left';

    const famAltTasks = queueSection(
      altFam,
      1, familiars.w, familiars.h,
      familiars.sx, altFY + 15,
      familiars.gx, familiars.gy
    );

    (await Promise.all(famAltTasks)).forEach((t, i) => {
      if (!t) return;
      ctx.strokeStyle = '#485968';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(t.x, t.y, t.w, t.h);
      drawFitted(ctx, t.img, t.x + 4, t.y + 4, 24, 24);

      const slot = altFam[i];
      ctx.fillStyle = 'white';
      ctx.font = '700 14px Roboto, Arial, sans-serif';
      ctx.fillText(slot.name || slot.label, t.x + 36, t.y + t.h / 2 + 5);
    });
  }

  // -----------------------------------------------------
  // 14) Save to Google Cloud Storage
  // -----------------------------------------------------
  const buffer = canvas.toBuffer('image/png');
  await bucket.file(`images/${id}.png`).save(buffer, {
    contentType: 'image/png',
    metadata: { cacheControl: 'public,max-age=0,no-cache' }
  });
}

// -----------------------------------------------------
// Helper: load local asset
// -----------------------------------------------------
async function loadLocal(name) {
  return loadImage(path.resolve(__dirname, '..', 'assets', name));
}

module.exports = { renderAndSaveImage };
