import { useCallback, useEffect, useRef, useState } from "react";
import { getEmbedStatus } from "../../api/embed-status";
import { buildEmbedLink } from "../../utility/embed-link";
import { buildShareEmbedLink, cleanEmbedLinksEnabled } from '../../utility/share-embed-link';
import type { InventoryLayout } from "../../hooks/useInventoryLayout";

interface Options {
  id?: string;
  layout: InventoryLayout;
  mode: "local" | "cloud";
  isDirty: boolean | null;
  busy: boolean;
  contentKey: string;
}
type Result = { key: string; state: "pending" | "ready" | "error"; revision?: string; checkedAt?: number; startedAt?: number };

export function useEmbedReadiness({ id, layout, mode, isDirty, busy, contentKey }: Options) {
  const enabled = Boolean(id && mode === "cloud" && isDirty === false && !busy);
  const key = JSON.stringify([id, layout, contentKey, enabled]);
  const currentKey = useRef(key);
  currentKey.current = key;
  const [result, setResult] = useState<Result>();
  const [retryCount, setRetryCount] = useState(0);
  const retry = useCallback(() => {
    setResult({ key: currentKey.current, state: "pending" });
    setRetryCount(count => count + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !id) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    const started = Date.now();
    const check = async () => {
      if (stopped || document.hidden) return;
      const request = new AbortController();
      controller = request;
      let ready = false;
      try {
        const status = await getEmbedStatus(id, layout, request.signal);
        if (stopped || request.signal.aborted || currentKey.current !== key) return;
        ready = status.state === "ready";
        setResult({ key, ...status, checkedAt: Date.now(), startedAt: started });
      } catch {
        if (stopped || request.signal.aborted || currentKey.current !== key) return;
        setResult({ key, state: "error", checkedAt: Date.now() });
      } finally {
        if (!ready && !stopped && !request.signal.aborted && controller === request && !document.hidden) {
          timer = setTimeout(check, 5000);
        }
      }
    };
    const onVisibility = () => {
      clearTimeout(timer);
      controller?.abort();
      if (!document.hidden) void check();
    };
    setResult({ key, state: "pending" });
    void check();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, id, layout, key, retryCount]);

  const state = result?.key === key ? result.state : "pending";
  const takingLonger = state === "pending" && result?.key === key &&
    result.startedAt !== undefined && (result.checkedAt ?? 0) - result.startedAt >= 60000;
  const label = mode === "local" || !id ? "Upload to cloud first"
    : busy ? "Preparing embed…"
    : isDirty ? "Save changes first"
    : state === "error" ? "Embed unavailable — retry"
    : state === "ready" ? "Copy embed link"
    : takingLonger ? "Still publishing embed…" : "Preparing embed…";

  const layoutName = layout === "7x4" ? "landscape" : "portrait";
  const checkedAt = result?.key === key ? result.checkedAt : undefined;
  const lastChecked = checkedAt ? ` Last checked at ${new Date(checkedAt).toLocaleTimeString()}.` : "";
  const detail = mode === "local" || !id ? "Upload this preset to the cloud to create a shareable embed."
    : busy ? "Waiting for the preset to finish loading or saving before checking its embed."
    : isDirty ? "Save your changes first so the embed can match this preset."
    : state === "error" ? `Could not check the published embed. Checks retry automatically, or click to retry now.${lastChecked}`
    : state === "ready" ? `The latest saved preset’s ${layoutName} embed is published and ready to copy.${lastChecked}`
    : checkedAt ? `Your preset is saved. Its ${layoutName} preview is being published separately and can take a few minutes. Further cloud saves may delay the latest preview. We check automatically.${lastChecked}`
    : `Checking whether the latest saved preset’s ${layoutName} embed is published.`;

  const copyUrl = useCallback(async () => {
    if (!enabled || !id || state !== "ready") return;
    try {
      const status = await getEmbedStatus(id, layout, undefined, true);
      if (currentKey.current !== key) return;
      setResult({ key, ...status, checkedAt: Date.now() });
      if (status.state === "ready") {
        if (cleanEmbedLinksEnabled()) return buildShareEmbedLink(id, layout, status.revision);
        const url = new URL(status.url || buildEmbedLink(id, layout));
        url.searchParams.set('v', status.revision);
        return url.href;
      }
    } catch {
      if (currentKey.current === key) setResult({ key, state: "error", checkedAt: Date.now() });
    }
    return;
  }, [enabled, id, layout, key, state]);

  return { label, detail, pending: enabled && state === "pending", takingLonger, ready: enabled && state === "ready", canRetry: enabled && (state === "error" || takingLonger), retry, copyUrl };
}
