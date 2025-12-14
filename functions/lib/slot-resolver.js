// lib/slot-resolver.js

const {
  FALLBACK_ICON,
  PVME_CDN,
  DISCORD_CDN,
} = require("./emoji-map");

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

module.exports = {
  resolveSlot,
  resolveArray,
};
