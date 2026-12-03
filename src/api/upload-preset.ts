// src/api/upload-preset.ts

import axios from "axios";
import { getAuth } from "../utility/firebase-init";
import { FunctionURLs } from "./function-urls";
import { rememberEmbedSource } from './embed-status';

import { type SavedPreset } from "../schemas/saved-preset-data";

export interface UploadPresetResponse {
  id: string;
  sourceRevision?: string;
}

export async function uploadPreset(
  data: SavedPreset,
  id?: string,
  expectedRevision?: string,
): Promise<UploadPresetResponse> {
  const payload = structuredClone(data);

  payload.equipmentSlots = (payload.equipmentSlots ?? []).slice(0, 12);
  payload.inventorySlots = (payload.inventorySlots ?? []).slice(0, 28);

  delete payload.presetImage;

  const url = `${FunctionURLs.uploadPreset}${id ? `?id=${encodeURIComponent(id)}` : ""}`;

  const idToken = await getAuth().currentUser?.getIdToken();

  const response = await axios.post<UploadPresetResponse>(url, payload, {
    ...(expectedRevision ? { timeout: 60000 } : {}),
    headers: {
      "Content-Type": "application/json",
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      ...(expectedRevision ? { "X-Preset-Revision": expectedRevision, "X-Preset-Update": "true" } : {}),
    },
  });

  if (response.data.sourceRevision && !expectedRevision) rememberEmbedSource(response.data.id, response.data.sourceRevision);
  return response.data;
}

