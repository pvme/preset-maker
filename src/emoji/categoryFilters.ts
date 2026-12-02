export function normalizeCategory(category?: string): string {
  return category?.trim().toLowerCase() ?? "";
}

export const GLOBAL_EXCLUDED_CATEGORIES = new Set([
  "slayer creatures",
  "boss/npcs",
  "npcs",
]);

export const REGULAR_SLOT_EXCLUDED_CATEGORIES = new Set([
  ...GLOBAL_EXCLUDED_CATEGORIES,
  "abilities - magic",
  "abilities - ranged",
  "abilities - melee",
  "abilities - necromancy",
  "abilities - defence / constitution",
  "abilities - other",
  "prayers",
  "relics",
  "status, effects and icons",
  "components",
  "pets",
  "teleports",
  "legacy auras",
  // Equivalent categories in the legacy catalogue.
  "magic abilities",
  "ranged abilities",
  "melee abilities",
  "necromancy abilities",
  "defence and constitution abilities",
  "unlockable abilities",
  "ability targetting",
  "invention components and gizmo shells",
  "boss pets",
]);
