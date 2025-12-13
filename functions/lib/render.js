// functions/lib/render.js

const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const { Storage } = require("@google-cloud/storage");
const { getFileContent } = require("./github");
const { drawCentered, drawFitted, queueSection } = require("./canvas");
const { BUCKET_NAME } = require("../config");

const storage = new Storage();
const bucket = storage.bucket(BUCKET_NAME);

// -----------------------------------------------------
// CONFIG
// -----------------------------------------------------

const FALLBACK_ICON = "https://img.pvme.io/images/xIoe7kR.png";
const EMOJI_MAP_URL =
  "https://raw.githubusercontent.com/pvme/pvme-settings/refs/heads/master/emojis/emojis_v2.json";

const PVME_CDN = "https://img.pvme.io/images/";
const DISCORD_CDN = "https://cdn.discordapp.com/emojis/";

// -----------------------------------------------------
// HELPERS
// -----------------------------------------------------

async function rawGithubJSONRequest(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function loadLocal(name) {
  return loadImage(path.resolve(__dirname, "..", "assets", name));
}

// -----------------------------------------------------
// EMOJI MAP
// -----------------------------------------------------

let ICON_LOOKUP = null;

async function loadIconMap() {
  if (ICON_LOOKUP) return ICON_LOOKUP;

  const json = await rawGithubJSONRequest(EMOJI_MAP_URL);
  const map = {};

  for (const category of json.categories) {
    for (const emoji of category.emojis) {
      if (!emoji.id) continue;

      const id = emoji.id.toLowerCase();
      map[id] = emoji;

      if (Array.isArray(emoji.id_aliases)) {
        for (const alias of emoji.id_aliases) {
          map[alias.toLowerCase()] = emoji;
        }
      }

      if (emoji.name) {
        map[emoji.name.replace(/\s+/g, "").toLowerCase()] = emoji;
      }
    }
  }

  ICON_LOOKUP = map;
  return map;
}

// -----------------------------------------------------
// SLOT RESOLUTION
// -----------------------------------------------------

function resolveSlot(slot, iconMap) {
  if (!slot) return null;

  const key =
    (slot.label || slot.id || slot.name || "").trim().toLowerCase();

  if (!key) return null;

  const emoji = iconMap[key];

  if (emoji?.emoji_id) {
    return { ...slot, image: `${DISCORD_CDN}${emoji.emoji_id}.png` };
  }

  if (emoji?.image) {
    return {
      ...slot,
      image: emoji.image.startsWith("http")
        ? emoji.image
        : `${PVME_CDN}${emoji.image}`,
    };
  }

  if (slot.image) {
    return { ...slot, image: slot.image };
  }

  return { ...slot, image: FALLBACK_ICON };
}

function resolveArray(arr, iconMap) {
  if (!Array.isArray(arr)) return [];
  return arr.map(s => resolveSlot(s, iconMap));
}

// -----------------------------------------------------
// MAIN RENDER
// -----------------------------------------------------

async function renderAndSaveImage(id) {
  const presetJson = await getFileContent(`presets/${id}.json`);
  const preset = JSON.parse(presetJson);

  const iconMap = await loadIconMap();

  preset.inventorySlots = resolveArray(preset.inventorySlots, iconMap);
  preset.equipmentSlots = resolveArray(preset.equipmentSlots, iconMap);

  preset.relics.primaryRelics =
    resolveArray(preset.relics.primaryRelics, iconMap);

  preset.familiars.primaryFamiliars =
    resolveArray(preset.familiars.primaryFamiliars, iconMap);

  const [bgInvEq, bgMain, slotBg] = await Promise.all([
    loadLocal("bgInventAndEquipment.png"),
    loadLocal("bgMain.png"),
    loadLocal("bg.png"),
  ]);

  const gutter = 15;
  const totalWidth = 510 + gutter * 2;
  const headerHeight = 50;
  const bottomColWidth = (totalWidth - 3 * gutter) / 2;

  const inventory = {
    cols: 7, rows: 4, w: 36, h: 32,
    sx: gutter + 10, sy: headerHeight + 8, gx: 7, gy: 4,
  };

  const equipment = {
    cols: 4, rows: 4, w: 32, h: 32,
    sx: 345, sy: headerHeight + 8, gx: 14, gy: 6,
  };

  const relics = {
    cols: 1, w: bottomColWidth, h: 32,
    sx: gutter, sy: headerHeight + bgInvEq.height + gutter, gy: 10,
  };

  const familiars = {
    cols: 1, w: bottomColWidth, h: 32,
    sx: gutter + bottomColWidth + gutter, sy: relics.sy, gy: 10,
  };

  const canvas = createCanvas(totalWidth, 2000);
  const ctx = canvas.getContext("2d");

  let maxY = 0;
  const track = (y, h = 0) => { maxY = Math.max(maxY, y + h); };

  for (let y = 0; y < canvas.height; y += bgMain.height) {
    ctx.drawImage(bgMain, 0, y);
  }

  ctx.drawImage(bgInvEq, gutter, headerHeight);

  ctx.font = "800 18px Roboto, Arial, sans-serif";
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(preset.presetName, totalWidth / 2, headerHeight / 2);

  ctx.textAlign = "left";

  // Inventory
  const invTasks = queueSection(
    preset.inventorySlots,
    inventory.cols, inventory.w, inventory.h,
    inventory.sx, inventory.sy, inventory.gx, inventory.gy
  );

  (await Promise.all(invTasks)).forEach(t => {
    if (!t) return;
    drawCentered(ctx, t.img, t.x, t.y, t.w, t.h);
    track(t.y, t.h);
  });

  // Equipment
  const eqTasks = queueSection(
    preset.equipmentSlots,
    equipment.cols, equipment.w, equipment.h,
    equipment.sx, equipment.sy, equipment.gx, equipment.gy
  );

  (await Promise.all(eqTasks)).forEach(t => {
    if (!t) return;
    ctx.drawImage(slotBg, t.x, t.y, t.w, t.h);
    drawCentered(ctx, t.img, t.x, t.y, t.w, t.h);
    track(t.y, t.h);
  });

  // Named lists
  async function drawNamedList(items, layout) {
    const tasks = queueSection(
      items,
      1, layout.w, layout.h,
      layout.sx, layout.sy, 0, layout.gy
    );

    const results = await Promise.all(tasks);

    results.forEach((t, i) => {
      if (!t) return;

      ctx.strokeStyle = "#485968";
      ctx.lineWidth = 0.75;
      ctx.strokeRect(t.x, t.y, t.w, t.h);

      drawFitted(ctx, t.img, t.x + 4, t.y + 4, 24, 24);

      const slot = items[i];
      ctx.fillStyle = "white";
      ctx.font = "700 14px Roboto, Arial, sans-serif";
      ctx.fillText(
        slot.name || slot.label,
        t.x + 36,
        t.y + t.h / 2
      );

      track(t.y, t.h);
    });
  }

  await drawNamedList(preset.relics.primaryRelics, relics);
  await drawNamedList(preset.familiars.primaryFamiliars, familiars);

  const finalHeight = Math.ceil(maxY + gutter);
  const trimmed = createCanvas(totalWidth, finalHeight);
  trimmed.getContext("2d").drawImage(canvas, 0, 0);

  const buffer = trimmed.toBuffer("image/png");
  await bucket.file(`images/${id}.png`).save(buffer, {
    contentType: "image/png",
    metadata: { cacheControl: "public,max-age=0,no-cache" },
  });
}

module.exports = { renderAndSaveImage };
