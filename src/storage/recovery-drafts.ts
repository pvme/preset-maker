import type { SavedPreset } from '../schemas/saved-preset-data';

export type RecoveryDraft = { snapshot: SavedPreset; baseRevision?: string; savedAt: number };
export function recoveryKey(mode: string, id: string, account?: string | null) {
  return `preset-draft:${JSON.stringify([mode, id, mode === 'cloud' ? account || 'signed-out' : 'local'])}`;
}
export function readDraft(key: string): RecoveryDraft | undefined {
  const raw = localStorage.getItem(key);
  if (!raw) return;
  const draft = JSON.parse(raw);
  if (!draft?.snapshot || typeof draft.snapshot.presetName !== 'string' || !Array.isArray(draft.snapshot.inventorySlots)) {
    throw new Error('Recovery draft is invalid');
  }
  return draft;
}
export function writeDraft(key: string, draft: RecoveryDraft) {
  localStorage.setItem(key, JSON.stringify(draft));
}
export function clearMatchingDraft(key: string, snapshot: SavedPreset) {
  const draft = readDraft(key);
  if (draft && JSON.stringify(draft.snapshot) === JSON.stringify(snapshot)) localStorage.removeItem(key);
}
