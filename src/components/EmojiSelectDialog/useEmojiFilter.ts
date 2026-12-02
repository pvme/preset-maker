// src/components/EmojiSelectDialog/useEmojiFilter.ts

import { useCallback, useMemo } from "react";
import fuzzysort from "fuzzysort";

import { SlotType } from "../../schemas/slot-type";
import type { EmojiEntry, EmojiMaps } from "../../emoji/types";
import { REGULAR_SLOT_EXCLUDED_CATEGORIES, normalizeCategory } from "../../emoji/categoryFilters";
import {
  UI_TO_PRESET_SLOT,
  UI_TO_EQUIPMENT_SLOT_LABEL,
} from "../PresetEditor/equipmentSlots";

interface Params {
  maps: EmojiMaps | null;
  slotType: SlotType;
  slotIndex: number;
  selectedIndices: string[];
  slotKey: string;
}

export interface EmojiFilterOption {
  id: string;
  eof_spec?: string;
}

const AURA_PRESET_SLOT = 8;
const AMMO_PRESET_SLOT = 9;

const MAX_VISIBLE_OPTIONS = 50;

export const useEmojiFilter = ({ maps, slotType, slotIndex }: Params) => {
  const all: EmojiEntry[] = useMemo(() => {
    if (!maps) return [];
    return Object.values(maps.byId).filter(
      (entry, index, arr) => arr.findIndex((e) => e.id === entry.id) === index,
    );
  }, [maps]);

  const matchesSpecialType = useCallback(
    (e: EmojiEntry) => {
      if (slotType === SlotType.Prayer) return e.preset_type === "prayer";
      if (slotType === SlotType.Relic) return e.preset_type === "relic";
      if (slotType === SlotType.Familiar) return e.preset_type === "familiar";
      if (slotType === SlotType.Aspect) return e.preset_type === "aspect";
      if (slotType === SlotType.AmmoSpells) {
        return (
          e.preset_type === "ammo" ||
          e.preset_type === "spell" ||
          e.preset_slot === AMMO_PRESET_SLOT
        );
      }
      return false;
    },
    [slotType],
  );

  const options = useMemo<EmojiFilterOption[]>(() => {
    if (!maps) return [];

    return all
      .filter((e) => {
        if (
          slotType === SlotType.Relic ||
          slotType === SlotType.Familiar ||
          slotType === SlotType.Aspect ||
          slotType === SlotType.AmmoSpells ||
        slotType === SlotType.Prayer
        ) {
          return matchesSpecialType(e);
        }

        if (REGULAR_SLOT_EXCLUDED_CATEGORIES.has(normalizeCategory(e.category))) return false;

        if (slotType === SlotType.Inventory) {
          if (e.preset_slot === AURA_PRESET_SLOT) return false;
          if (e.preset_type === "relic") return false;
          if (e.preset_type === "aspect") return false;
          if (e.preset_type === "ammo") return false;
          if (e.preset_type === "spell") return false;
          return true;
        }

        if (slotType === SlotType.Equipment) {
          const expectedPresetSlot = UI_TO_PRESET_SLOT[slotIndex];
          if (expectedPresetSlot == null) return false;
          if (e.preset_slot === AURA_PRESET_SLOT) return false;
          return e.preset_slot === expectedPresetSlot;
        }

        return false;
      })
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
          a.id.localeCompare(b.id, undefined, { sensitivity: "base" }),
      )
      .map((e) => ({ id: e.id }));
  }, [maps, all, slotType, slotIndex, matchesSpecialType]);

  const filterOptions = useCallback(
    (opts: EmojiFilterOption[], state: { inputValue: string }) => {
      if (!maps) return opts.slice(0, MAX_VISIBLE_OPTIONS);

      const query = state.inputValue.trim().toLowerCase();

      const enriched = opts.map((o) => ({
        ...o,
        name: maps.get(o.id)?.name ?? "",
        eofSpec: maps.get(o.id)?.eof_spec ?? "",
        aliases: maps.get(o.id)?.id_aliases ?? [],
      }));

      if (!query) {
        return enriched
          .slice(0, MAX_VISIBLE_OPTIONS)
          .map((o) => ({ id: o.id }));
      }

      const tokens = query.split(/\s+/).filter(Boolean);

      const ranked = enriched
        .map((option) => {
          const name = option.name.toLowerCase();
          const id = option.id.toLowerCase();
          const eofSpec = option.eofSpec.toLowerCase();
          const aliases = option.aliases.map((alias) => alias.toLowerCase());

          let totalScore = 0;

          for (const token of tokens) {
            const nameMatch = fuzzysort.single(token, name);
            const idMatch = fuzzysort.single(token, id);
            const eofSpecMatch = fuzzysort.single(token, eofSpec);
            const aliasMatches = aliases
              .map((alias) => fuzzysort.single(token, alias))
              .filter((match): match is Fuzzysort.Result => match !== null);

            const bestMatch = [nameMatch, idMatch, eofSpecMatch, ...aliasMatches]
              .filter((match): match is Fuzzysort.Result => match !== null)
              .sort((a, b) => b.score - a.score)[0];

            if (!bestMatch) return null;

            totalScore += bestMatch.score;
          }

          const startsWithFirstToken =
            name.startsWith(tokens[0]) ||
            aliases.some((alias) => alias.startsWith(tokens[0]));

          return {
            option,
            totalScore,
            startsWithFirstToken,
          };
        })
        .filter(
          (
            entry,
          ): entry is {
            option: EmojiFilterOption & {
              name: string;
              eofSpec: string;
              aliases: string[];
            };
            totalScore: number;
            startsWithFirstToken: boolean;
          } => entry !== null,
        )
        .sort((a, b) => {
          if (a.startsWithFirstToken !== b.startsWithFirstToken) {
            return a.startsWithFirstToken ? -1 : 1;
          }

          if (a.totalScore !== b.totalScore) {
            return b.totalScore - a.totalScore;
          }

          return (
            a.option.name.localeCompare(b.option.name, undefined, {
              sensitivity: "base",
            }) ||
            a.option.id.localeCompare(b.option.id, undefined, {
              sensitivity: "base",
            })
          );
        })
        .slice(0, MAX_VISIBLE_OPTIONS);

      return ranked.flatMap((entry) => {
        const specMatchesQuery =
          entry.option.eofSpec &&
          tokens.some((token) => fuzzysort.single(token, entry.option.eofSpec));

        return [
          { id: entry.option.id },
          ...(specMatchesQuery
            ? [{ id: entry.option.id, eof_spec: entry.option.eofSpec }]
            : []),
        ];
      });
    },
    [maps],
  );

  const filterRecent = useCallback(
    (id: string) => {
      if (!maps) return false;
      const e = maps.get(id);
      if (!e) return false;

      if (
        slotType === SlotType.Relic ||
        slotType === SlotType.Familiar ||
        slotType === SlotType.Aspect ||
        slotType === SlotType.AmmoSpells ||
        slotType === SlotType.Prayer
      ) {
        return matchesSpecialType(e);
      }

      if (REGULAR_SLOT_EXCLUDED_CATEGORIES.has(normalizeCategory(e.category))) return false;

      if (slotType === SlotType.Inventory) {
        if (e.preset_slot === AURA_PRESET_SLOT) return false;
        if (e.preset_type === "relic") return false;
        if (e.preset_type === "aspect") return false;
        if (e.preset_type === "ammo") return false;
        if (e.preset_type === "spell") return false;
        return true;
      }

      if (slotType === SlotType.Equipment) {
        const expectedPresetSlot = UI_TO_PRESET_SLOT[slotIndex];
        if (expectedPresetSlot == null) return false;
        if (e.preset_slot === AURA_PRESET_SLOT) return false;
        return e.preset_slot === expectedPresetSlot;
      }

      return false;
    },
    [maps, slotType, slotIndex, matchesSpecialType],
  );

  const dialogTitle = useMemo(() => {
    if (slotType === SlotType.Prayer) return "Select prayer";
    if (slotType === SlotType.Relic) return "Select relic";
    if (slotType === SlotType.Familiar) return "Select familiar";
    if (slotType === SlotType.Aspect) return "Select aspect";
    if (slotType === SlotType.AmmoSpells) return "Select ammo/spell";
    if (slotType === SlotType.Equipment) {
      const label = UI_TO_EQUIPMENT_SLOT_LABEL[slotIndex];
      return label ? `Select ${label} slot` : "Select worn slot";
    }
    return "Select backpack item";
  }, [slotType, slotIndex]);

  return {
    ready: !!maps,
    options,
    filterOptions,
    filterRecent,
    dialogTitle,
  };
};
