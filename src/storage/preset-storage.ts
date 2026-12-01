// src/storage/preset-storage.ts

import { LocalPresetStorage } from "./LocalPresetStorage";
import { CloudPresetStorage } from "./CloudPresetStorage";
import { normalizePreset } from "../redux/store/reducers/normalizePreset";
import { type Preset } from "../schemas/preset";
import { type PresetSummary } from "../schemas/preset-summary";
import { type SavedPreset } from "../schemas/saved-preset-data";

export const loadPresetById = async (
  id: string
): Promise<{
  data: Preset;
  presetId: string;
  source: "local" | "cloud";
}> => {
  let raw: SavedPreset;
  try {
    raw = await LocalPresetStorage.getPreset(id);
  } catch (error: any) {
    // Corrupt local JSON/catalogue failures must not trigger a cloud lookup.
    if (error?.code !== 'LOCAL_PRESET_NOT_FOUND') throw error;
    raw = await CloudPresetStorage.getPreset(id);
    return { data: await normalizePreset(raw), presetId: raw.presetId ?? id, source: 'cloud' };
  }
  return { data: await normalizePreset(raw), presetId: raw.presetId ?? id, source: 'local' };
};

//
// Storage adapter contract (RAW only)
//
export interface PresetStorage {
  getPreset(id: string): Promise<SavedPreset>;
  savePreset(preset: SavedPreset, id?: string): Promise<string>;
  listRecentPresets(): Promise<PresetSummary[]>;
  saveToRecentPresets(summary: PresetSummary): void;
}
