function blankSlot() {
  return { id: "" };
}

function normaliseSlot(slot) {
  if (!slot) return blankSlot();

  if (typeof slot === "object") {
    if (typeof slot.id === "string") return { id: slot.id };
    if (typeof slot.label === "string") return { id: slot.label };
  }

  if (typeof slot === "string") {
    return { id: slot };
  }

  return blankSlot();
}

function normaliseSlotArray(arr, size) {
  const safe = Array.isArray(arr) ? arr : [];
  return Array.from({ length: size }, (_, i) => normaliseSlot(safe[i]));
}

function normaliseRelicOrFamiliar(entry) {
  if (!entry) return { id: "" };
  if (typeof entry.id === "string") return { id: entry.id };
  if (typeof entry.label === "string") return { id: entry.label };
  return { id: "" };
}

function normaliseBreakdownIndex(slotIndex, equipmentLength) {
  if (!Number.isInteger(slotIndex)) return null;

  // Legacy layout:
  // 0..10 unchanged, 11 = aura (drop), 12 = pocket -> 11
  if (equipmentLength >= 13) {
    if (slotIndex === 11) return null;
    if (slotIndex > 11) {
      const shifted = slotIndex - 1;
      return shifted < 12 ? shifted : null;
    }
  }

  return slotIndex >= 0 && slotIndex < 12 ? slotIndex : null;
}

function normaliseBreakdown(breakdown, equipmentLength) {
  if (!Array.isArray(breakdown)) return [];

  return breakdown
    .filter(
      (b) =>
        b &&
        (b.slotType === "inventory" || b.slotType === "equipment") &&
        Number.isInteger(b.slotIndex),
    )
    .flatMap((b) => {
      if (b.slotType === "inventory") {
        if (b.slotIndex < 0 || b.slotIndex >= 28) return [];
        return [
          {
            slotType: "inventory",
            slotIndex: b.slotIndex,
            description: String(b.description ?? ""),
          },
        ];
      }

      const nextIndex = normaliseBreakdownIndex(b.slotIndex, equipmentLength);
      if (nextIndex === null) return [];

      return [
        {
          slotType: "equipment",
          slotIndex: nextIndex,
          description: String(b.description ?? ""),
        },
      ];
    });
}

function normaliseEquipmentSlots(arr) {
  const safe = Array.isArray(arr) ? arr.map(normaliseSlot) : [];

  // Legacy 13-slot format:
  // 0..10 unchanged, 11 = aura (drop), 12 = pocket -> 11
  if (safe.length >= 13) {
    return Array.from({ length: 12 }, (_, i) => {
      if (i <= 10) return safe[i] ?? blankSlot();
      return safe[12] ?? blankSlot(); // new index 11 = old pocket
    });
  }

  return normaliseSlotArray(safe, 12);
}

function normalizePresetToV2(input) {
  const rawEquipment = Array.isArray(input?.equipmentSlots)
    ? input.equipmentSlots
    : [];

  return {
    presetName: input?.presetName ?? "Unnamed preset",
    presetNotes: input?.presetNotes ?? "",
    equipmentSlots: normaliseEquipmentSlots(rawEquipment),
    inventorySlots: normaliseSlotArray(input?.inventorySlots, 28),
    breakdown: normaliseBreakdown(input?.breakdown, rawEquipment.length),
    relics: {
      primaryRelics: (input?.relics?.primaryRelics || []).map(
        normaliseRelicOrFamiliar,
      ),
      alternativeRelics: (input?.relics?.alternativeRelics || []).map(
        normaliseRelicOrFamiliar,
      ),
    },
    familiars: {
      primaryFamiliars: (input?.familiars?.primaryFamiliars || []).map(
        normaliseRelicOrFamiliar,
      ),
      alternativeFamiliars: (input?.familiars?.alternativeFamiliars || []).map(
        normaliseRelicOrFamiliar,
      ),
    },
  };
}

module.exports = {
  normalizePresetToV2,
};
