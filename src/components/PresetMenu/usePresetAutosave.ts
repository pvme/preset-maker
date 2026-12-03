import { useCallback, useEffect, useRef, useState } from 'react';
import { toSavedPreset } from '../../utility/saved-content';
import { LocalPresetStorage } from '../../storage/LocalPresetStorage';
import { getEmbedSourceRevision, rememberEmbedSource } from '../../api/embed-status';
import { uploadPreset } from '../../api/upload-preset';
import { getAuth } from '../../utility/firebase-init';
import { clearMatchingDraft, readDraft, recoveryKey, writeDraft, type RecoveryDraft } from '../../storage/recovery-drafts';
import { normalizePreset } from '../../redux/store/reducers/normalizePreset';
import { addRecentPreset } from '../../storage/recent-presets';

type Options = {
  id?: string; mode: 'local' | 'cloud'; account?: string | null; preset: any;
  isDirty: boolean; loaded: boolean; canEditCloud: boolean; markClean: (snapshot: any) => void; onSaved?: () => void; onRestore?: (preset: any) => void;
};
type SaveState = { key: string; generation?: number; saving?: boolean; error?: string; stale?: boolean };

export function usePresetAutosave(options: Options) {
  const { id, mode, account, isDirty, loaded, canEditCloud } = options;
  const key = id ? recoveryKey(mode, id, account) : '';
  const signature = JSON.stringify(toSavedPreset(options.preset));
  const lifecycle = useRef({ key, loaded, generation: 0 });
  if (lifecycle.current.key !== key || loaded && !lifecycle.current.loaded) lifecycle.current.generation++;
  lifecycle.current.key = key; lifecycle.current.loaded = loaded;
  const generation = lifecycle.current.generation;
  const baseRevision = id && mode === 'cloud' ? getEmbedSourceRevision(id) : undefined;
  const current = useRef({ ...options, key, signature, baseRevision, generation });
  current.current = { ...options, key, signature, baseRevision, generation };
  const sessions = useRef(new Map<string, typeof current.current>());
  if (loaded && key) sessions.current.set(key, current.current);
  const [state, setState] = useState<SaveState>({ key: '' });
  const [recovery, setRecovery] = useState<{ key: string; draft: RecoveryDraft }>();
  const failedRestore = useRef<RecoveryDraft>();
  const [draftError, setDraftError] = useState<string>();
  const [settled, setSettled] = useState(0);
  const inFlight = useRef<Promise<void> | undefined>(undefined);
  const manualPending = useRef<string>();
  const blocked = useRef<string>();
  const staleSession = useRef<{ key: string; generation: number }>();
  useEffect(() => { blocked.current = undefined; }, [key, generation]);
  const lastEdit = useRef({ key, signature, at: Date.now() });
  if (lastEdit.current.key !== key || lastEdit.current.signature !== signature) lastEdit.current = { key, signature, at: Date.now() };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const saveRef = useRef<(manual?: boolean) => Promise<void>>(async () => {});

  const save = useCallback(async (manual = true) => {
    const captured = current.current;
    if (!captured.id || !captured.loaded || !captured.isDirty
      || staleSession.current?.key === captured.key && staleSession.current.generation === captured.generation) return;
    if (captured.mode === 'cloud' && (!captured.canEditCloud || !getEmbedSourceRevision(captured.id))) return;
    if (inFlight.current) {
      if (manual) manualPending.current = captured.key;
      await inFlight.current;
      return;
    }
    if (!manual && blocked.current === captured.key) return;
    blocked.current = undefined;
    const snapshot = JSON.parse(captured.signature);
    const expected = captured.baseRevision;
    setState({ key: captured.key, generation: captured.generation, saving: true });
    const operation = Promise.resolve().then(async () => {
      let confirmedRevision: string | undefined;
      try {
        if (captured.mode === 'cloud') {
          if (current.current.account !== captured.account) throw new Error('Account changed; sign in before retrying this save.');
          try { confirmedRevision = (await uploadPreset(snapshot, captured.id, expected)).sourceRevision; }
          catch (error: any) {
            if (error?.response?.status !== 401) throw error;
            if (current.current.account !== captured.account) throw error;
            await getAuth().currentUser?.getIdToken(true);
            confirmedRevision = (await uploadPreset(snapshot, captured.id, expected)).sourceRevision;
          }
          if (!confirmedRevision || !/^[a-f0-9]{64}$/.test(confirmedRevision)) throw new Error('The server did not confirm the saved revision. Reload before retrying.');
        } else await LocalPresetStorage.savePreset(snapshot, captured.id);
        try { addRecentPreset({ presetId: captured.id!, presetName: snapshot.presetName, source: captured.mode }); }
        catch { /* Recent-list storage is independent of the confirmed save. */ }
        try { clearMatchingDraft(captured.key, snapshot); } catch { /* Saved data remains confirmed even if draft cleanup fails. */ }
        const sameSession = current.current.key === captured.key && current.current.generation === captured.generation;
        if (confirmedRevision && (sameSession || current.current.id !== captured.id)) rememberEmbedSource(captured.id!, confirmedRevision);
        const last = sessions.current.get(captured.key);
        if (last && last.generation === captured.generation && last.signature !== captured.signature) {
          last.baseRevision = confirmedRevision; persist(last);
        }
        if (mounted.current && sameSession) {
          captured.markClean(snapshot);
          try { captured.onSaved?.(); } catch { /* Do not invalidate a confirmed save when refreshing the recent list fails. */ }
          setState({ key: captured.key, generation: captured.generation });
          // Retain newer edits under the newly confirmed server revision.
          if (current.current.signature !== captured.signature) {
            current.current.baseRevision = confirmedRevision;
            persist(current.current);
          }
        } else if (mounted.current && current.current.key === captured.key && confirmedRevision) {
          blocked.current = captured.key;
          staleSession.current = { key: captured.key, generation: current.current.generation };
          setState({ key: captured.key, generation: current.current.generation, stale: true,
            error: 'A save completed after this preset was reloaded. Reload again before continuing.' });
        }
      } catch (error: any) {
        if (current.current.key === captured.key && current.current.generation === captured.generation) blocked.current = captured.key;
        const last = sessions.current.get(captured.key);
        if (!last || last.generation === captured.generation) persist(last || captured);
        if (mounted.current && current.current.key === captured.key && current.current.generation === captured.generation) setState({ key: captured.key, generation: captured.generation,
          error: error?.response?.data?.error || error?.message || 'Save failed' });
      } finally {
        inFlight.current = undefined;
        if (mounted.current) setSettled(value => value + 1);
        if (manualPending.current === current.current.key && blocked.current !== current.current.key) {
          manualPending.current = undefined;
          // React must commit the acknowledged baseline before checking again.
          setTimeout(() => { if (mounted.current) void saveRef.current(true); }, 0);
        } else manualPending.current = undefined;
      }
    });
    inFlight.current = operation;
    await operation;
  }, []);
  saveRef.current = save;

  function persist(value: typeof current.current) {
    if (!value.id || !value.loaded || !value.isDirty) return;
    try {
      writeDraft(value.key, { snapshot: JSON.parse(value.signature),
        baseRevision: value.baseRevision, savedAt: Date.now() });
    } catch { if (mounted.current) setDraftError('Could not store a recovery draft. Keep this tab open or export your preset.'); }
  }

  // A session keeps its own last content when route/account state changes.
  useEffect(() => {
    if (!key || !loaded) return;
    let last = current.current;
    try { const draft = readDraft(key); setRecovery(draft ? { key, draft } : undefined); }
    catch { setDraftError('Could not read the recovery draft.'); }
    const flush = () => { last = sessions.current.get(key) || last; persist(last); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      flush();
      if (last.isDirty) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      flush();
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [key, loaded]);

  useEffect(() => {
    if (!id || !loaded || !isDirty) return;
    const captured = current.current;
    const timer = setTimeout(() => persist(captured), 1000);
    return () => clearTimeout(timer);
  }, [key, signature, isDirty, loaded]);

  const draft = recovery?.key === key ? recovery.draft : undefined;
  const canRestore = Boolean(draft && !isDirty && (mode === 'local' || draft.baseRevision && draft.baseRevision === baseRevision));
  const restoring = Boolean(loaded && canRestore && options.onRestore && failedRestore.current !== draft
    && (mode === 'local' || account && canEditCloud));
  useEffect(() => {
    if (!restoring || !draft) return;
    const captured = current.current;
    let cancelled = false;
    if (JSON.stringify(draft.snapshot) === signature) {
      try { clearMatchingDraft(key, draft.snapshot); } catch { /* Already matches the confirmed content. */ }
      setRecovery(undefined);
      return;
    }
    void normalizePreset(draft.snapshot).then(restored => {
      const latest = current.current;
      if (cancelled || latest.key !== captured.key || latest.generation !== captured.generation
        || !latest.loaded || latest.isDirty || latest.signature !== captured.signature
        || latest.mode === 'cloud' && (!latest.canEditCloud || latest.baseRevision !== draft.baseRevision)) return;
      // Keep the loaded baseline: restored content must remain unsaved until acknowledged.
      latest.onRestore?.(restored);
      setRecovery(undefined);
    }).catch(() => {
      if (cancelled) return;
      failedRestore.current = draft;
      setDraftError('Could not restore the recovery draft. Export it to keep your changes.');
    });
    return () => { cancelled = true; };
  }, [key, generation, loaded, restoring, draft, signature]);

  const saving = state.key === key && state.generation === generation && Boolean(state.saving);
  useEffect(() => {
    if (!id || !loaded || !isDirty || restoring || saving || inFlight.current || blocked.current === key
      || mode === 'cloud' && !canEditCloud) return;
    const delay = mode === 'local' ? 1000 : 30000;
    const timer = setTimeout(() => void save(false), Math.max(0, lastEdit.current.at + delay - Date.now()));
    return () => clearTimeout(timer);
  }, [key, signature, isDirty, loaded, saving, mode, canEditCloud, save, settled, restoring]);

  const error = state.key === key && state.generation === generation ? state.error : undefined;
  const needsReload = state.key === key && state.generation === generation && Boolean(state.stale);
  const delay = mode === 'local' ? 1000 : 30000;
  const countdownRef = useRef<{ key: string; duration: number; elapsed: number }>();
  const countdownKey = id && loaded && isDirty && !restoring && !saving && !inFlight.current
    && blocked.current !== key && !needsReload && (mode === 'local' || canEditCloud)
    ? JSON.stringify([key, generation, signature, lastEdit.current.at]) : undefined;
  if (!countdownKey) countdownRef.current = undefined;
  else if (countdownRef.current?.key !== countdownKey) countdownRef.current = {
    key: countdownKey, duration: delay, elapsed: Math.min(delay, Math.max(0, Date.now() - lastEdit.current.at)) };
  const countdown = countdownRef.current;
  return { restoring, countdown, save: () => save(true), saving, needsReload, error, draftError, draft, canRestore,
    dismissRecovery: () => setRecovery(undefined),
    label: saving ? (isDirty ? 'Saving…' : 'Saving…') : error ? 'Save failed' : isDirty ? 'Unsaved changes' : 'Saved' };
}
