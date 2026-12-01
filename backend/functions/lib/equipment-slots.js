// functions/lib/equipment-slots.js

const UI_TO_PRESET_SLOT = [1, 12, 10, 4, 2, 5, 3, 6, 7, 11, 9, 13];

const UI_TO_EQUIPMENT_SLOT_LABEL = [
  "head",
  "cape",
  "neck",
  "weapon",
  "body",
  "shield",
  "legs",
  "hands",
  "feet",
  "ring",
  "ammo",
  "pocket",
];

const SLOT_LABEL_TO_PRESET_SLOT = Object.fromEntries(
  UI_TO_EQUIPMENT_SLOT_LABEL.map((label, i) => [label, UI_TO_PRESET_SLOT[i]]),
);

module.exports = {
  SLOT_LABEL_TO_PRESET_SLOT,
};
