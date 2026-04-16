const { createCanvas } = require("canvas");
const { Storage } = require("@google-cloud/storage");

const { getFileContent } = require("./github");
const { drawCentered, drawFitted, queueSection } = require("./canvas");
const { loadIconMap } = require("./emoji-map");
const { resolveArray, resolveSlot } = require("./slot-resolver");
const { loadLocal } = require("./assets");
const { normalizePresetToV2 } = require("./normalizePreset");
const { BUCKET_NAME } = require("../config");

const storage = new Storage();
const bucket = storage.bucket(BUCKET_NAME);

// -----------------------------------------------------
// Helpers
// -----------------------------------------------------

function getSlotDisplayName(slot, iconMap) {
  if (!slot) return "";
  return slot.name || slot.label || iconMap?.byId?.[slot.id]?.name || "";
}

function drawSectionHeading(ctx, text, x, y) {
  ctx.fillStyle = "white";
  ctx.font = "700 14px Roboto, Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
}

async function drawNamedRow(ctx, slot, layout, iconMap, track) {
  const { x, y, w, h } = layout;

  ctx.strokeStyle = "#485968";
  ctx.lineWidth = 0.75;
  ctx.strokeRect(x, y, w, h);

  if (slot?.image) {
    const { loadImage } = require("canvas");
    try {
      const res = await fetch(slot.image);
      if (res.ok) {
        const buffer = Buffer.from(await res.arrayBuffer());
        const img = await loadImage(buffer);
        drawFitted(ctx, img, x + 4, y + 4, 24, 24);
      }
    } catch {
      // leave icon blank if it fails
    }
  }

  ctx.fillStyle = "white";
  ctx.font = "700 14px Roboto, Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(getSlotDisplayName(slot, iconMap), x + 36, y + h / 2);

  track(y, h);
}

async function drawNamedList(ctx, items, layout, iconMap, track) {
  for (let i = 0; i < items.length; i += 1) {
    const slot = items[i];
    const rowY = layout.sy + i * (layout.h + layout.gy);

    await drawNamedRow(
      ctx,
      slot,
      {
        x: layout.sx,
        y: rowY,
        w: layout.w,
        h: layout.h,
      },
      iconMap,
      track,
    );
  }
}

// -----------------------------------------------------
// MAIN RENDER
// -----------------------------------------------------

async function renderAndSaveImage(id) {
  const presetJson = await getFileContent(`presets/${id}.json`);
  const preset = normalizePresetToV2(JSON.parse(presetJson));

  const iconMap = await loadIconMap();

  preset.inventorySlots = resolveArray(preset.inventorySlots, iconMap);
  preset.equipmentSlots = resolveArray(preset.equipmentSlots, iconMap);
  preset.relics = resolveArray(preset.relics, iconMap);
  preset.AmmoSpells = resolveArray(preset.AmmoSpells, iconMap);
  preset.familiar = resolveSlot(preset.familiar, iconMap);
  preset.aspect = resolveSlot(preset.aspect, iconMap);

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
    cols: 7,
    rows: 4,
    w: 36,
    h: 32,
    sx: gutter + 10,
    sy: headerHeight + 8,
    gx: 7,
    gy: 4,
  };

  const equipment = {
    cols: 4,
    rows: 4,
    w: 32,
    h: 32,
    sx: 345,
    sy: headerHeight + 8,
    gx: 14,
    gy: 6,
  };

  const bottomStartY = headerHeight + bgInvEq.height + gutter;
  const headingGap = 18;
  const rowGap = 10;
  const rowHeight = 32;
  const sectionGap = 18;

  const leftColX = gutter;
  const rightColX = gutter + bottomColWidth + gutter;

  const canvas = createCanvas(totalWidth, 2000);
  const ctx = canvas.getContext("2d");

  let maxY = 0;
  const track = (y, h = 0) => {
    maxY = Math.max(maxY, y + h);
  };

  // Background tiling
  for (let y = 0; y < canvas.height; y += bgMain.height) {
    ctx.drawImage(bgMain, 0, y);
  }

  ctx.drawImage(bgInvEq, gutter, headerHeight);

  // Header text
  ctx.font = "800 18px Roboto, Arial, sans-serif";
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(preset.presetName, totalWidth / 2, headerHeight / 2);
  ctx.textAlign = "left";

  // -------------------------------------------------
  // Inventory
  // -------------------------------------------------

  const invTasks = queueSection(
    preset.inventorySlots,
    inventory.cols,
    inventory.w,
    inventory.h,
    inventory.sx,
    inventory.sy,
    inventory.gx,
    inventory.gy,
  );

  (await Promise.all(invTasks)).forEach((t) => {
    if (!t) return;
    drawCentered(ctx, t.img, t.x, t.y, t.w, t.h);
    track(t.y, t.h);
  });

  // -------------------------------------------------
  // Equipment
  // -------------------------------------------------

  const eqTasks = queueSection(
    preset.equipmentSlots,
    equipment.cols,
    equipment.w,
    equipment.h,
    equipment.sx,
    equipment.sy,
    equipment.gx,
    equipment.gy,
  );

  (await Promise.all(eqTasks)).forEach((t) => {
    if (!t) return;
    ctx.drawImage(slotBg, t.x, t.y, t.w, t.h);
    drawCentered(ctx, t.img, t.x, t.y, t.w, t.h);
    track(t.y, t.h);
  });

  // -------------------------------------------------
  // Bottom sections
  // -------------------------------------------------

  let leftY = bottomStartY;
  let rightY = bottomStartY;

  // Aspect
  drawSectionHeading(ctx, "Aspect", leftColX, leftY + 12);
  leftY += headingGap;

  await drawNamedRow(
    ctx,
    preset.aspect,
    {
      x: leftColX,
      y: leftY,
      w: bottomColWidth,
      h: rowHeight,
    },
    iconMap,
    track,
  );

  leftY += rowHeight + sectionGap;

  // Familiar
  drawSectionHeading(ctx, "Familiar", leftColX, leftY + 12);
  leftY += headingGap;

  await drawNamedRow(
    ctx,
    preset.familiar,
    {
      x: leftColX,
      y: leftY,
      w: bottomColWidth,
      h: rowHeight,
    },
    iconMap,
    track,
  );

  leftY += rowHeight;

  // Relics
  drawSectionHeading(ctx, "Relics", rightColX, rightY + 12);
  rightY += headingGap;

  await drawNamedList(
    ctx,
    preset.relics,
    {
      sx: rightColX,
      sy: rightY,
      w: bottomColWidth,
      h: rowHeight,
      gy: rowGap,
    },
    iconMap,
    track,
  );

  rightY +=
    preset.relics.length * rowHeight + (preset.relics.length - 1) * rowGap;
  rightY += sectionGap;

  // Spell / Ammo
  drawSectionHeading(ctx, "Spell / Ammo", rightColX, rightY + 12);
  rightY += headingGap;

  await drawNamedList(
    ctx,
    preset.AmmoSpells,
    {
      sx: rightColX,
      sy: rightY,
      w: bottomColWidth,
      h: rowHeight,
      gy: rowGap,
    },
    iconMap,
    track,
  );

  // -------------------------------------------------
  // Trim + save
  // -------------------------------------------------

  const finalHeight = Math.ceil(maxY + gutter);
  const trimmed = createCanvas(totalWidth, finalHeight);
  trimmed.getContext("2d").drawImage(canvas, 0, 0);

  const buffer = trimmed.toBuffer("image/png");

  await bucket.file(`images/${id}.png`).save(buffer, {
    contentType: "image/png",
    metadata: {
      cacheControl: "public,max-age=0,no-cache",
    },
  });
}

module.exports = { renderAndSaveImage };
