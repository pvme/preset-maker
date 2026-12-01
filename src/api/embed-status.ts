import axios from "axios";
import { FunctionURLs } from "./function-urls";
import { getDevHeaders } from "./get-headers";
import type { InventoryLayout } from "../hooks/useInventoryLayout";
import { buildEmbedLink } from '../utility/embed-link';

const sourceRevisions = new Map<string, string>();
export function rememberEmbedSource(id: string, revision: string) {
  if (/^[a-f0-9]{64}$/.test(revision)) sourceRevisions.set(id, revision);
}

export async function getEmbedStatus(id: string, layout: InventoryLayout, signal?: AbortSignal) {
  signal = signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000);
  const expected = sourceRevisions.get(id);
  if (expected) {
    const statusUrl = new URL('../status.json', buildEmbedLink(id, layout));
    const response = await fetch(statusUrl, { signal, cache: 'no-store' });
    if (response.status === 404) {
      if (import.meta.env.VITE_LOCAL_ONLY === 'true') {
        const missing = await response.json();
        if (missing.code === 'LOCAL_PRESET_NOT_FOUND') throw new Error('Preset not found in the isolated local store');
      }
      return { state: 'pending' as const };
    }
    if (!response.ok) {
      const failure = await response.json().catch(() => null);
      throw new Error(failure?.state === 'failed' && typeof failure.error === 'string' ? failure.error : 'Embed status unavailable');
    }
    const record = await response.json();
    if (response.status === 202 && record.state === 'pending') return { state: 'pending' as const };
    if (typeof record.current !== 'boolean') throw new Error('Invalid embed status response');
    const image = record.images?.[layout];
    if (!record.current || record.sourceRevision !== expected || !/^[a-f0-9]{64}$/.test(record.revision) || !/^images\/(?:[A-Za-z0-9_-]{1,160}\/)?[a-f0-9]{64}\.webp$/.test(image?.file)) return { state: 'pending' as const };
    const resources = await Promise.all([buildEmbedLink(id, layout), new URL(`../${image.file}`, statusUrl).href]
      .map(url => fetch(url, { method: 'HEAD', signal, cache: 'no-store' })));
    if (resources.some(resource => resource.status === 404)) return { state: 'pending' as const };
    if (resources.some(resource => !resource.ok)) throw new Error('Embed page or image unavailable');
    return { state: 'ready' as const, revision: record.revision as string };
  }
  // Compatibility for an older backend during rollout. New load/save responses
  // remember the source revision, so normal polling only reads static objects.
  const { data } = await axios.get(`${FunctionURLs.getPreset}?id=${encodeURIComponent(id)}&embedStatus=${layout}`, {
    headers: getDevHeaders(), signal, timeout: 15000,
  });
  if (data?.state === "pending") return { state: "pending" as const };
  if (data?.state === "ready" && typeof data.revision === "string" && /^[a-f0-9]{64}$/.test(data.revision)) {
    return { state: "ready" as const, revision: data.revision };
  }
  throw new Error("Invalid embed status response");
}
