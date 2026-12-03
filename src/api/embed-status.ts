import axios from "axios";
import { FunctionURLs } from "./function-urls";
import { getDevHeaders } from "./get-headers";
import type { InventoryLayout } from "../hooks/useInventoryLayout";
import { buildEmbedLink } from '../utility/embed-link';
import { getEmbedPublisher } from './embed-publisher';

const sourceRevisions = new Map<string, string>();
export function getEmbedSourceRevision(id: string) { return sourceRevisions.get(id); }
export function rememberEmbedSource(id: string, revision: string) {
  if (/^[a-f0-9]{64}$/.test(revision)) sourceRevisions.set(id, revision);
}

async function staticStatus(id: string, layout: InventoryLayout, expected: string, base: string, signal: AbortSignal, direct = false) {
  async function pending() {
    if (direct) {
      const response = await fetch(new URL(`states/${encodeURIComponent(id)}.json`, base), { signal, cache: 'no-store' });
      if (response.ok) {
        const state = await response.json();
        if (state.sourceRevision === expected && ['pending', 'failed'].includes(state.state)) {
          if (state.state === 'failed' || state.deadlineAt <= Date.now()) throw new Error(state.error || 'Publication retry window expired; re-save to retry.');
          return { state: 'pending' as const };
        }
      } else if (response.status !== 404) throw new Error('Embed publication state unavailable');
    }
    return { state: 'pending' as const };
  }
  const url = buildEmbedLink(id, layout, base);
  const statusUrl = new URL('../status.json', url);
  const response = await fetch(statusUrl, { signal, cache: 'no-store' });
  if (response.status === 404) {
    if (import.meta.env.VITE_LOCAL_ONLY === 'true') {
      const missing = await response.json();
      if (missing.code === 'LOCAL_PRESET_NOT_FOUND') throw new Error('Preset not found in the isolated local store');
    }
    return pending();
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.state === 'failed' && typeof failure.error === 'string' ? failure.error : 'Embed status unavailable');
  }
  const record = await response.json();
  if (response.status === 202 && record.state === 'pending') return { state: 'pending' as const };
  if (record.state === 'deleted') throw new Error('Preset publication was deleted');
  if (typeof record.current !== 'boolean') throw new Error('Invalid embed status response');
  const image = record.images?.[layout];
  if (!record.current || record.sourceRevision !== expected || !/^[a-f0-9]{64}$/.test(record.revision) || !/^images\/(?:[A-Za-z0-9_-]{1,160}\/)?[a-f0-9]{64}\.webp$/.test(image?.file)) return pending();
  const resources = await Promise.all([url, new URL(`../${image.file}`, statusUrl).href]
    .map(url => fetch(url, { method: 'HEAD', signal, cache: 'no-store' })));
  if (resources.some(resource => resource.status === 404)) return pending();
  if (resources.some(resource => !resource.ok)) throw new Error('Embed page or image unavailable');
  return { state: 'ready' as const, revision: record.revision as string, url };
}

export async function getEmbedStatus(id: string, layout: InventoryLayout, signal?: AbortSignal, refreshPublisher = false) {
  signal = signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000);
  const expected = sourceRevisions.get(id);
  if (expected) {
    const config = await getEmbedPublisher(refreshPublisher);
    if (config.publisher !== 'gcp') return staticStatus(id, layout, expected, config.embedBaseUrl, signal);
    let failure: unknown;
    try {
      const result = await staticStatus(id, layout, expected, config.embedBaseUrl, signal, true);
      if (result.state === 'ready') return result;
    } catch (error) { failure = error; }
    // Untouched presets keep their matching Pages embed until saved under GCP.
    const backup = await staticStatus(id, layout, expected, config.pagesEmbedBaseUrl, signal);
    if (backup.state === 'ready') return backup;
    if (failure) throw failure;
    return { state: 'pending' as const };
  }
  // Compatibility for an older backend during rollout. New load/save responses
  // remember the source revision, so normal polling only reads static objects.
  const { data } = await axios.get(`${FunctionURLs.getPreset}?id=${encodeURIComponent(id)}&embedStatus=${layout}`, {
    headers: getDevHeaders(), signal, timeout: 15000,
  });
  if (data?.state === "pending") return { state: "pending" as const };
  if (data?.state === "ready" && typeof data.revision === "string" && /^[a-f0-9]{64}$/.test(data.revision)) {
    return { state: "ready" as const, revision: data.revision, url: typeof data.url === 'string' ? data.url : undefined };
  }
  throw new Error("Invalid embed status response");
}
