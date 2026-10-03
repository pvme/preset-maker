function blankSlot() {
  return { id: "" };
}

function normaliseSlot(slot) {
  if (!slot) return blankSlot();

  if (typeof slot === "object") {
    const id =
      typeof slot.id === "string"
        ? slot.id
        : typeof slot.label === "string"
          ? slot.label
          : "";
    const eofSpec =
      typeof slot.eof_spec === "string" && slot.eof_spec.trim()
        ? slot.eof_spec.trim()
        : undefined;

    if (id) return { id, ...(eofSpec ? { eof_spec: eofSpec } : {}) };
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

function migrateLegacyBreakdown(input, equipmentLength) {
  if (Array.isArray(input?.breakdown) && input.breakdown.length > 0) {
    return input.breakdown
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

  const breakdown = [];

  if (Array.isArray(input?.inventorySlots)) {
    input.inventorySlots.forEach((slot, index) => {
      if (
        typeof slot?.breakdownNotes === "string" &&
        slot.breakdownNotes.trim()
      ) {
        breakdown.push({
          slotType: "inventory",
          slotIndex: index,
          description: slot.breakdownNotes,
        });
      }
    });
  }

  if (Array.isArray(input?.equipmentSlots)) {
    input.equipmentSlots.forEach((slot, index) => {
      const nextIndex = normaliseBreakdownIndex(index, equipmentLength);
      if (nextIndex === null) return;

      if (
        typeof slot?.breakdownNotes === "string" &&
        slot.breakdownNotes.trim()
      ) {
        breakdown.push({
          slotType: "equipment",
          slotIndex: nextIndex,
          description: slot.breakdownNotes,
        });
      }
    });
  }

  return breakdown;
}

function normaliseEquipmentSlots(arr) {
  const safe = Array.isArray(arr) ? arr.map(normaliseSlot) : [];

  // Legacy 13-slot format:
  // 0..10 unchanged, 11 = aura (drop), 12 = pocket -> 11
  if (safe.length >= 13) {
    return Array.from({ length: 12 }, (_, i) => {
      if (i <= 10) return safe[i] ?? blankSlot();
      return safe[12] ?? blankSlot();
    });
  }

  return normaliseSlotArray(safe, 12);
}

function normalizePresetToV2(input) {
  const rawEquipment = Array.isArray(input?.equipmentSlots)
    ? input.equipmentSlots
    : [];

  const legacyPrimaryFamiliar = Array.isArray(
    input?.familiars?.primaryFamiliars,
  )
    ? input.familiars.primaryFamiliars[0]
    : undefined;

  const legacyPrimaryRelics = Array.isArray(input?.relics?.primaryRelics)
    ? input.relics.primaryRelics
    : [];

  const flatRelics =
    Array.isArray(input?.relics) && !input?.relics?.primaryRelics
      ? input.relics
      : legacyPrimaryRelics;

  return {
    presetName: input?.presetName ?? "Unnamed preset",
    presetNotes: input?.presetNotes ?? "",

    equipmentSlots: normaliseEquipmentSlots(rawEquipment),
    inventorySlots: normaliseSlotArray(input?.inventorySlots, 28),

    breakdown: migrateLegacyBreakdown(input, rawEquipment.length),

    familiar: input?.familiar
      ? normaliseSlot(input.familiar)
      : legacyPrimaryFamiliar
        ? normaliseSlot(legacyPrimaryFamiliar)
        : blankSlot(),

    relics: normaliseSlotArray(flatRelics, 3),

    prayers: normaliseSlotArray(input?.prayers, 3),

    aspect: input?.aspect ? normaliseSlot(input.aspect) : blankSlot(),

    ammoSpells: normaliseSlotArray(input?.ammoSpells ?? input?.AmmoSpells, 3),
  };
}

module.exports = {
  normalizePresetToV2,
};
