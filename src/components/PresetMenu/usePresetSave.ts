// src/components/Menu/usePresetSave.ts

import { useCallback, useState } from "react";
import { useSnackbar } from "notistack";

import { addRecentPreset } from "../../storage/recent-presets";
import { LocalPresetStorage } from "../../storage/LocalPresetStorage";
import { toSavedPreset } from "../../utility/saved-content";
import { useGlobalLoading } from "../../storage/GlobalLoadingContext";

import {
  type SavedPreset,
  EMPTY_SAVED_PRESET,
} from "../../schemas/saved-preset-data";

export function usePresetSave({
  preset,
  presetName,
  mode,
  id,
  markClean,
  setRecentList,
  ordinarySave,
  ordinarySaving = false,
}: {
  preset: any;
  presetName: string;
  mode: "local" | "cloud";
  id?: string;
  markClean: () => void;
  setRecentList: (list: any[]) => void;
  ordinarySave: () => Promise<void>;
  ordinarySaving?: boolean;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const { beginGlobalSave, endGlobalSave } = useGlobalLoading();
  const [isSaving, setIsSaving] = useState(false);

  const save = ordinarySave;

  const saveAs = useCallback(
    async (newName: string) => {
      setIsSaving(true);
      beginGlobalSave("Saving…");

      try {
        const payload: SavedPreset = {
          ...toSavedPreset(preset),
          presetName: newName,
        };

        const newId = await LocalPresetStorage.savePreset(payload);

        addRecentPreset({
          presetId: newId,
          presetName: newName,
          source: "local",
        });

        setRecentList(
          JSON.parse(localStorage.getItem("recentPresets") || "[]"),
        );

        markClean();
        enqueueSnackbar("Preset created locally!", { variant: "success" });
        return newId;
      } catch (err: any) {
        enqueueSnackbar(`Save failed: ${err.message}`, { variant: "error" });
      } finally {
        setIsSaving(false);
        endGlobalSave();
      }
    },
    [
      preset,
      enqueueSnackbar,
      beginGlobalSave,
      endGlobalSave,
      markClean,
      setRecentList,
    ],
  );

  const saveFresh = useCallback(
    async (newName: string) => {
      setIsSaving(true);
      beginGlobalSave("Saving…");

      try {
        const payload: SavedPreset = {
          ...EMPTY_SAVED_PRESET,
          presetName: newName,
        };

        const newId = await LocalPresetStorage.savePreset(payload);

        addRecentPreset({
          presetId: newId,
          presetName: newName,
          source: "local",
        });

        setRecentList(
          JSON.parse(localStorage.getItem("recentPresets") || "[]"),
        );

        markClean();
        enqueueSnackbar("Preset created locally!", { variant: "success" });
        return newId;
      } catch (err: any) {
        enqueueSnackbar(`Save failed: ${err.message}`, { variant: "error" });
      } finally {
        setIsSaving(false);
        endGlobalSave();
      }
    },
    [enqueueSnackbar, beginGlobalSave, endGlobalSave, markClean, setRecentList],
  );

  return {
    save,
    saveAs,
    saveFresh,
    isSaving: isSaving || ordinarySaving,
  };
}
