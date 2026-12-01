// functions/lib/canvas.js

const { loadImage } = require("canvas");

/**
 * Load a remote image via fetch → Buffer → loadImage.
 * Required for node-canvas on Windows.
 */
async function loadRemoteImage(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const buffer = Buffer.from(await res.arrayBuffer());
    return await loadImage(buffer);
  } catch {
    return null;
  }
}

/**
 * Draw an image at its natural size, centred in a slot.
 */
function drawCentered(ctx, img, x, y, slotW, slotH) {
  const offsetX = x + (slotW - img.width) / 2;
  const offsetY = y + (slotH - img.height) / 2;
  ctx.drawImage(img, offsetX, offsetY);
}

/**
 * Draw an image scaled down to fit within a slot, preserving aspect ratio.
 */
function drawFitted(ctx, img, x, y, slotW, slotH) {
  const scale = Math.min(slotW / img.width, slotH / img.height);
  const w = img.width * scale;
  const h = img.height * scale;

  const offsetX = x + (slotW - w) / 2;
  const offsetY = y + (slotH - h) / 2;

  ctx.drawImage(img, offsetX, offsetY, w, h);
}

/**
 * Queue image-loading tasks for a grid section.
 *
 * @returns {Promise<{img,x,y,w,h}>[]}
 */
function queueSection(
  itemsArray,
  cols,
  slotW,
  slotH,
  startX,
  startY,
  gapX,
  gapY
) {
  if (!Array.isArray(itemsArray)) return [];

  return itemsArray
    .map((it, i) => {
      if (!it || !it.image) return null;

      const x = startX + (i % cols) * (slotW + gapX);
      const y = startY + Math.floor(i / cols) * (slotH + gapY);

      return loadRemoteImage(it.image).then(img => {
        if (!img) return null;
        return { img, x, y, w: slotW, h: slotH };
      });
    })
    .filter(Boolean);
}

module.exports = {
  drawCentered,
  drawFitted,
  queueSection,
};
