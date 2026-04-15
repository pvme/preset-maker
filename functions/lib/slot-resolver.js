// lib/slot-resolver.js

const { FALLBACK_ICON, PVME_CDN, DISCORD_CDN } = require("./emoji-map");

const { SLOT_LABEL_TO_PRESET_SLOT } = require("./equipment-slots");

function resolveSlot(slot, iconMap) {
  if (!slot) return null;

  const idKey = slot.id?.trim().toLowerCase();
  const labelKey = slot.label?.trim().toLowerCase();
  const nameKey = slot.name?.replace(/\s+/g, "").toLowerCase();

  // Empty slot → render nothing
  if (!idKey && !labelKey && !nameKey) {
    return null;
  }

  // Defensive guard for bad cache
  if (!iconMap?.byId) {
    console.error("Invalid iconMap structure", iconMap);
    return { ...slot, image: FALLBACK_ICON };
  }

  let emoji = null;

  // 1. ID (strongest)
  if (idKey && iconMap.byId[idKey]) {
    emoji = iconMap.byId[idKey];
  }

  // 2. Explicit label
  else if (labelKey && iconMap.byLabel[labelKey]) {
    emoji = iconMap.byLabel[labelKey];
  }

  // 3. Name fallback
  else if (nameKey && iconMap.byName[nameKey]) {
    emoji = iconMap.byName[nameKey];
  }

  // 4. Slot label (e.g., "cape")
  else if (labelKey && SLOT_LABEL_TO_PRESET_SLOT[labelKey]) {
    const slotNum = SLOT_LABEL_TO_PRESET_SLOT[labelKey];
    emoji = iconMap.bySlot?.[slotNum]?.[0];
  }

  // 5. Slot number ("2")
  else if (idKey && !isNaN(Number(idKey))) {
    const slotNum = Number(idKey);
    emoji = iconMap.bySlot?.[slotNum]?.[0];
  }

  if (emoji?.emoji_id) {
    return {
      ...slot,
      name: slot.name || slot.label || emoji.name,
      image: `${DISCORD_CDN}${emoji.emoji_id}.png`,
    };
  }

  if (emoji?.image) {
    return {
      ...slot,
      name: slot.name || slot.label || emoji.name,
      image: emoji.image.startsWith("http")
        ? emoji.image
        : `${PVME_CDN}${emoji.image}`,
    };
  }

  // At this point: non-empty slot but unresolved → fallback is correct
  return { ...slot, image: FALLBACK_ICON };
}

function resolveArray(arr, iconMap) {
  if (!Array.isArray(arr)) return [];
  return arr.map((s) => resolveSlot(s, iconMap));
}

module.exports = {
  resolveSlot,
  resolveArray,
};
