import { useState } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { usePresetAutosave } from '../src/components/PresetMenu/usePresetAutosave';
import { usePresetDirtyState } from '../src/components/PresetMenu/usePresetDirtyState';
import { EMPTY_SAVED_PRESET } from '../src/schemas/saved-preset-data';
import { recoveryKey, readDraft, writeDraft } from '../src/storage/recovery-drafts';

const mocks = vi.hoisted(() => ({ local: vi.fn(), upload: vi.fn(), token: vi.fn(), normalize: vi.fn(), revisions: new Map<string, string>() }));
vi.mock('../src/redux/store/reducers/normalizePreset', () => ({ normalizePreset: mocks.normalize }));
vi.mock('../src/storage/LocalPresetStorage', () => ({ LocalPresetStorage: { savePreset: mocks.local } }));
vi.mock('../src/api/upload-preset', () => ({ uploadPreset: mocks.upload }));
vi.mock('../src/api/embed-status', () => ({ getEmbedSourceRevision: (id: string) => mocks.revisions.get(id), rememberEmbedSource: (id: string, revision: string) => mocks.revisions.set(id, revision) }));
vi.mock('../src/utility/firebase-init', () => ({ getAuth: () => ({ currentUser: { getIdToken: mocks.token } }) }));
const preset = (name: string) => ({ ...structuredClone(EMPTY_SAVED_PRESET), presetName: name });
const initial = { id: 'one', mode: 'local' as 'local' | 'cloud', account: 'staff', loaded: true, canEditCloud: false, preset: preset('Initial') };
function useEditor(props: typeof initial) {
  const dirty = usePresetDirtyState(props.preset);
  const autosave = usePresetAutosave({ ...props, isDirty: dirty.isDirty, markClean: dirty.markClean });
  return { ...autosave, dirty: dirty.isDirty, markClean: dirty.markClean };
}
async function advance(ms: number) { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); }
beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); mocks.revisions.clear(); mocks.normalize.mockImplementation(async value => value);
  mocks.local.mockResolvedValue('one'); mocks.upload.mockResolvedValue({ id: 'one', sourceRevision: 'b'.repeat(64) }); mocks.token.mockResolvedValue('token');
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

test('local autosave debounces meaningful content and ignores selection and unchanged content', async () => {
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: { ...initial.preset, selectedSlots: ['1'] } as any });
  await advance(2000); expect(mocks.local).not.toHaveBeenCalled();
  rerender({ ...initial, preset: preset('Edit') }); await advance(999); expect(mocks.local).not.toHaveBeenCalled();
  rerender({ ...initial, preset: preset('Latest') }); await advance(999); expect(mocks.local).not.toHaveBeenCalled();
  await advance(1); expect(mocks.local).toHaveBeenCalledTimes(1); expect(result.current.dirty).toBe(false);
  expect(mocks.local.mock.calls[0][0].presetName).toBe('Latest');
});
test('manual saving bypasses debounce and edits during a save remain dirty without overlap', async () => {
  let complete!: () => void;
  mocks.local.mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('First') });
  act(() => { void result.current.save(); }); await advance(0);
  rerender({ ...initial, preset: preset('Second') }); await advance(2000);
  expect(mocks.local).toHaveBeenCalledTimes(1); expect(result.current.dirty).toBe(true);
  await act(async () => complete()); expect(result.current.dirty).toBe(true);
  await advance(1); expect(mocks.local).toHaveBeenCalledTimes(2);
  expect(mocks.local.mock.calls[1][0].presetName).toBe('Second'); expect(result.current.dirty).toBe(false);
});
test('cloud drafts persist after one second but saves wait 30 seconds and confirmed permission', async () => {
  mocks.revisions.set('one', 'a'.repeat(64));
  const props = { ...initial, mode: 'cloud' as const };
  const { rerender } = renderHook(useEditor, { initialProps: props });
  rerender({ ...props, preset: preset('Cloud edit') }); await advance(1000);
  expect(readDraft(recoveryKey('cloud', 'one', 'staff'))?.snapshot.presetName).toBe('Cloud edit');
  await advance(30000); expect(mocks.upload).not.toHaveBeenCalled();
  rerender({ ...props, preset: preset('Another edit'), canEditCloud: true });
  await advance(29999); expect(mocks.upload).not.toHaveBeenCalled();
  await advance(1); expect(mocks.upload).toHaveBeenCalledWith(expect.objectContaining({ presetName: 'Another edit' }), 'one', 'a'.repeat(64));
});
test('failed saves retain drafts and edits without automatic retry storms', async () => {
  mocks.local.mockRejectedValueOnce(new Error('Quota exceeded'));
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('Keep me') }); await advance(1000);
  expect(result.current.error).toBe('Quota exceeded'); expect(result.current.dirty).toBe(true);
  await advance(120000); expect(mocks.local).toHaveBeenCalledTimes(1);
  expect(readDraft(recoveryKey('local', 'one'))?.snapshot.presetName).toBe('Keep me');
  await act(async () => result.current.save()); expect(mocks.local).toHaveBeenCalledTimes(2);
});
test('navigation flushes the exact last draft and old completion cannot clean the next preset', async () => {
  let complete!: () => void;
  mocks.local.mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('Old edit') }); act(() => { void result.current.save(); }); await advance(0);
  rerender({ ...initial, preset: preset('Last millisecond edit') });
  rerender({ ...initial, id: 'two', loaded: false, preset: preset('New preset') });
  expect(readDraft(recoveryKey('local', 'one'))?.snapshot.presetName).toBe('Last millisecond edit');
  act(() => result.current.markClean(preset('New preset')));
  await act(async () => complete()); expect(result.current.dirty).toBe(false);
});
test('old cloud recovery drafts are never restored over a different confirmed revision', () => {
  mocks.revisions.set('one', 'b'.repeat(64));
  writeDraft(recoveryKey('cloud', 'one', 'staff'), { snapshot: preset('Old draft'), baseRevision: 'a'.repeat(64), savedAt: 1 });
  const { result } = renderHook(useEditor, { initialProps: { ...initial, mode: 'cloud' } });
  expect(result.current.draft?.snapshot.presetName).toBe('Old draft'); expect(result.current.canRestore).toBe(false);
});
test('browser lifecycle flushes draft before debounce and warns while dirty', () => {
  const { rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('Closing') });
  const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(readDraft(recoveryKey('local', 'one'))?.snapshot.presetName).toBe('Closing');
});

test('a manual click during a save queues only the latest snapshot', async () => {
  let complete!: () => void;
  mocks.local.mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('First') }); act(() => { void result.current.save(); }); await advance(0);
  rerender({ ...initial, preset: preset('Latest') }); act(() => { void result.current.save(); void result.current.save(); });
  expect(mocks.local).toHaveBeenCalledTimes(1);
  await act(async () => complete()); await advance(0);
  expect(mocks.local).toHaveBeenCalledTimes(2);
  expect(mocks.local.mock.calls[1][0].presetName).toBe('Latest');
});

test('authentication expiry refreshes once, then retains draft and pauses on rejection', async () => {
  mocks.revisions.set('one', 'a'.repeat(64));
  mocks.upload.mockRejectedValue({ response: { status: 401, data: { error: 'Sign in again' } } });
  const props = { ...initial, mode: 'cloud' as const, canEditCloud: true };
  const { result, rerender } = renderHook(useEditor, { initialProps: props });
  rerender({ ...props, preset: preset('Expired auth') }); await advance(30000);
  expect(mocks.token).toHaveBeenCalledWith(true); expect(mocks.upload).toHaveBeenCalledTimes(2);
  expect(result.current.dirty).toBe(true); expect(result.current.error).toBe('Sign in again');
  await advance(120000); expect(mocks.upload).toHaveBeenCalledTimes(2);
  expect(readDraft(recoveryKey('cloud', 'one', 'staff'))?.snapshot.presetName).toBe('Expired auth');
});

test('edits to another preset are saved after an earlier request settles', async () => {
  let complete!: () => void;
  mocks.local.mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('First') }); act(() => { void result.current.save(); }); await advance(0);
  rerender({ ...initial, id: 'two', preset: preset('Loaded second') });
  act(() => result.current.markClean(preset('Loaded second')));
  rerender({ ...initial, id: 'two', preset: preset('Second edited') }); await advance(2000);
  expect(mocks.local).toHaveBeenCalledTimes(1);
  await act(async () => complete()); await advance(1);
  expect(mocks.local.mock.calls[1]).toEqual([expect.objectContaining({ presetName: 'Second edited' }), 'two']);
});

test('a late save failure cannot replace a newer draft after navigation', async () => {
  let fail!: () => void;
  mocks.local.mockImplementationOnce(() => new Promise<void>((_, reject) => { fail = () => reject(new Error('Offline')); }));
  const { result, rerender } = renderHook(useEditor, { initialProps: initial });
  rerender({ ...initial, preset: preset('Submitted') }); act(() => { void result.current.save(); }); await advance(0);
  rerender({ ...initial, preset: preset('Newer draft') });
  rerender({ ...initial, id: 'two', loaded: false });
  await act(async () => fail());
  expect(readDraft(recoveryKey('local', 'one'))?.snapshot.presetName).toBe('Newer draft');
});

test('a save finishing after reloading the same cloud preset cannot clean it or enable copying', async () => {
  mocks.revisions.set('one', 'a'.repeat(64));
  let complete!: () => void;
  mocks.upload.mockImplementationOnce(() => new Promise(resolve => { complete = () => resolve({ id: 'one', sourceRevision: 'b'.repeat(64) }); }));
  const props = { ...initial, mode: 'cloud' as const, canEditCloud: true };
  const { result, rerender } = renderHook(useEditor, { initialProps: props });
  rerender({ ...props, preset: preset('Submitted') }); act(() => { void result.current.save(); }); await advance(0);
  rerender({ ...props, loaded: false });
  rerender({ ...props, loaded: true }); act(() => result.current.markClean(props.preset));
  await act(async () => complete());
  expect(result.current.needsReload).toBe(true); expect(result.current.dirty).toBe(false);
  expect(mocks.revisions.get('one')).toBe('a'.repeat(64));
});

test('drafts retain the original base revision if a later lookup observes different cloud content', async () => {
  mocks.revisions.set('one', 'a'.repeat(64));
  const props = { ...initial, mode: 'cloud' as const };
  const { rerender } = renderHook(useEditor, { initialProps: props });
  rerender({ ...props, preset: preset('Based on A') });
  mocks.revisions.set('one', 'b'.repeat(64));
  await advance(1000);
  expect(readDraft(recoveryKey('cloud', 'one', 'staff'))?.baseRevision).toBe('a'.repeat(64));
});

test('confirmed cloud saves remain confirmed if the recent-list cache is corrupt', async () => {
  mocks.upload.mockResolvedValue({ id: 'one', sourceRevision: 'b'.repeat(64) });
  mocks.revisions.set('one', 'a'.repeat(64));
  localStorage.setItem('recentPresets', 'invalid JSON');
  const props = { ...initial, mode: 'cloud' as const, canEditCloud: true };
  const { result, rerender } = renderHook(useEditor, { initialProps: props });
  rerender({ ...props, preset: preset('Saved anyway') });
  await act(async () => result.current.save());
  expect(result.current.dirty).toBe(false); expect(result.current.error).toBeUndefined();
  expect(mocks.revisions.get('one')).toBe('b'.repeat(64));
});

function useRecoveringEditor(props: typeof initial) {
  const [content, setContent] = useState(props.preset);
  const dirty = usePresetDirtyState(content);
  const autosave = usePresetAutosave({ ...props, preset: content, isDirty: dirty.isDirty,
    markClean: dirty.markClean, onRestore: setContent });
  return { ...autosave, content, setContent, dirty: dirty.isDirty };
}
test('matching cloud draft restores only after confirmed login permission and remains dirty until saved', async () => {
  const revision = 'a'.repeat(64);
  mocks.revisions.set('one', revision);
  writeDraft(recoveryKey('cloud', 'one', 'staff'), { snapshot: preset('Recovered edit'), baseRevision: revision, savedAt: 1 });
  const props = { ...initial, mode: 'cloud' as const };
  const { result, rerender } = renderHook(useRecoveringEditor, { initialProps: props });
  await advance(0);
  expect(result.current.content.presetName).toBe('Initial');
  expect(mocks.normalize).not.toHaveBeenCalled();
  rerender({ ...props, canEditCloud: true }); await advance(0);
  expect(result.current.content.presetName).toBe('Recovered edit');
  expect(result.current.dirty).toBe(true); expect(result.current.draft).toBeUndefined();
  expect(result.current.label).toBe('Unsaved changes');
  await advance(29999); expect(mocks.upload).not.toHaveBeenCalled();
  await advance(1); expect(mocks.upload).toHaveBeenCalledTimes(1); expect(result.current.dirty).toBe(false);
});
test('recovery never automatically replaces a newer confirmed cloud revision', async () => {
  mocks.revisions.set('one', 'b'.repeat(64));
  writeDraft(recoveryKey('cloud', 'one', 'staff'), { snapshot: preset('Old edit'), baseRevision: 'a'.repeat(64), savedAt: 1 });
  const { result } = renderHook(useRecoveringEditor, { initialProps: { ...initial, mode: 'cloud', canEditCloud: true } });
  await advance(60000);
  expect(result.current.content.presetName).toBe('Initial'); expect(result.current.dirty).toBe(false);
  expect(mocks.normalize).not.toHaveBeenCalled(); expect(mocks.upload).not.toHaveBeenCalled();
  expect(result.current.draft?.snapshot.presetName).toBe('Old edit');
});
test('edits during asynchronous recovery are preserved', async () => {
  let complete!: (value: any) => void;
  mocks.normalize.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  mocks.revisions.set('one', 'a'.repeat(64));
  writeDraft(recoveryKey('cloud', 'one', 'staff'), { snapshot: preset('Draft'), baseRevision: 'a'.repeat(64), savedAt: 1 });
  const { result } = renderHook(useRecoveringEditor, { initialProps: { ...initial, mode: 'cloud', canEditCloud: true } });
  act(() => result.current.setContent(preset('New typing')));
  await act(async () => complete(preset('Draft')));
  expect(result.current.content.presetName).toBe('New typing'); expect(result.current.dirty).toBe(true);
});
test('countdown resets on meaningful edits and survives UI-only changes', async () => {
  mocks.revisions.set('one', 'a'.repeat(64));
  const props = { ...initial, mode: 'cloud' as const, canEditCloud: true };
  const { result, rerender } = renderHook(useEditor, { initialProps: props });
  rerender({ ...props, preset: preset('Edit') });
  const firstKey = result.current.countdown!.key;
  expect(result.current.countdown!.duration).toBe(30000);
  await advance(15000);
  rerender({ ...props, preset: { ...preset('Edit'), selectedSlots: ['2'] } as any });
  expect(result.current.countdown!.key).toBe(firstKey);
  expect(result.current.countdown!.elapsed).toBe(0); // CSS animation continues; its delay must not change.
  rerender({ ...props, preset: preset('New edit') });
  expect(result.current.countdown!.key).not.toBe(firstKey); expect(result.current.countdown!.elapsed).toBe(0);
  await advance(29999); expect(mocks.upload).not.toHaveBeenCalled();
  await advance(1); expect(mocks.upload).toHaveBeenCalledTimes(1);
});

test('signing back in restores the matching account draft automatically', async () => {
  mocks.revisions.set('one', 'a'.repeat(64));
  writeDraft(recoveryKey('cloud', 'one', 'staff'), { snapshot: preset('Before logout'), baseRevision: 'a'.repeat(64), savedAt: 1 });
  const props = { ...initial, mode: 'cloud' as const, account: '' };
  const { result, rerender } = renderHook(useRecoveringEditor, { initialProps: props });
  await advance(0); expect(result.current.content.presetName).toBe('Initial');
  rerender({ ...props, account: 'staff', canEditCloud: true }); await advance(0);
  expect(result.current.content.presetName).toBe('Before logout'); expect(result.current.dirty).toBe(true);
});
test('an identical recovery draft is cleared without a save or a dirty editor', async () => {
  const key = recoveryKey('local', 'one');
  writeDraft(key, { snapshot: preset('Initial'), savedAt: 1 });
  const { result } = renderHook(useRecoveringEditor, { initialProps: initial });
  await advance(2000);
  expect(result.current.draft).toBeUndefined(); expect(readDraft(key)).toBeUndefined();
  expect(result.current.dirty).toBe(false); expect(mocks.local).not.toHaveBeenCalled();
});
test('failed recovery remains exportable and does not retry automatically', async () => {
  mocks.normalize.mockRejectedValueOnce(new Error('Invalid draft'));
  const key = recoveryKey('local', 'one');
  writeDraft(key, { snapshot: preset('Keep draft'), savedAt: 1 });
  const { result } = renderHook(useRecoveringEditor, { initialProps: initial });
  await advance(10000);
  expect(mocks.normalize).toHaveBeenCalledTimes(1); expect(result.current.draftError).toContain('Could not restore');
  expect(result.current.draft?.snapshot.presetName).toBe('Keep draft'); expect(readDraft(key)).toBeDefined();
});
