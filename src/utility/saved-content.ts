import type { SavedPreset } from "../schemas/saved-preset-data";

function savedItem(item: { id?: string; eof_spec?: string } | undefined) {
  const id = item?.id ?? "";
  const eofSpec = item?.eof_spec?.trim();
  return { id, ...(eofSpec ? { eof_spec: eofSpec } : {}) };
}

function trimFilled(
  list: { id: string; eof_spec?: string }[] | undefined,
  max?: number,
) {
  const safe = Array.isArray(list) ? list : [];
  const trimmed = safe.filter((item) => item?.id).map(savedItem);
  return typeof max === "number" ? trimmed.slice(0, max) : trimmed;
}

export function toSavedPreset(preset: any): SavedPreset {
  return {
    presetName: preset?.presetName ?? "",
    presetNotes: preset?.presetNotes ?? "",
    inventorySlots: (preset?.inventorySlots ?? []).slice(0, 28).map(savedItem),
    equipmentSlots: (preset?.equipmentSlots ?? []).slice(0, 12).map(savedItem),
    familiar: savedItem(preset?.familiar),
    relics: trimFilled(preset?.relics, 3),
    prayers: trimFilled(preset?.prayers, 3),
    aspect: savedItem(preset?.aspect),
    ammoSpells: trimFilled(preset?.ammoSpells, 3),
    breakdown: Array.isArray(preset?.breakdown) ? preset.breakdown.map((entry: any) => ({ slotType: entry.slotType, slotIndex: entry.slotIndex, description: entry.description })) : [],
  };
}

