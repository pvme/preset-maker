import React from 'react';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { GlobalLoadingProvider, useGlobalLoading } from '../src/storage/GlobalLoadingContext';
import { LoadingScreen } from '../src/components/LoadingScreen/LoadingScreen';
import { HeaderBar } from '../src/components/HeaderBar/HeaderBar';
import { usePresetSave } from '../src/components/PresetMenu/usePresetSave';

const mocks = vi.hoisted(() => ({
  login: vi.fn(), save: vi.fn(), snackbar: vi.fn(),
  auth: { currentUser: null, onIdTokenChanged: () => () => {} },
}));
vi.mock('../src/utility/firebase-init', () => ({
  getAuth: () => mocks.auth,
  signInWithCustomToken: mocks.login,
  signOut: vi.fn(),
}));
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.snackbar }) }));
vi.mock('../src/components/HelpDialog/HelpDialog', () => ({ HelpDialog: () => null }));
vi.mock('../src/storage/CloudPresetStorage', () => ({ CloudPresetStorage: { savePreset: mocks.save } }));

function Status() {
  const { isGlobalLoading, loadingTitle, loadingText } = useGlobalLoading();
  return <LoadingScreen open={isGlobalLoading} title={loadingTitle} detail={loadingText} />;
}
beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  window.history.replaceState({}, '', '/');
  localStorage.clear();
});

test('overlapping operations retain the remaining message and finish independently', () => {
  const { result } = renderHook(() => useGlobalLoading(), { wrapper: GlobalLoadingProvider });
  let endLogin!: () => void;
  let endUpload!: () => void;
  act(() => { endLogin = result.current.beginOperation('Logging in', 'Verifying account'); });
  const begin = result.current.beginOperation;
  act(() => { endUpload = result.current.beginOperation('Uploading', 'Saving online'); });
  expect(result.current.beginOperation).toBe(begin);
  act(() => endUpload());
  expect(result.current.isGlobalLoading).toBe(true);
  expect(result.current.loadingTitle).toBe('Logging in');
  act(() => { endUpload(); endLogin(); });
  expect(result.current.isGlobalLoading).toBe(false);
});

test.each([false, true])('login shows a pending dialog until success/failure (failure: %s)', async fail => {
  let finish!: () => void;
  mocks.login.mockImplementation(() => new Promise<void>((resolve, reject) => {
    finish = () => fail ? reject(new Error('offline')) : resolve();
  }));
  window.history.replaceState({}, '', '/?authToken=test-token');
  render(<GlobalLoadingProvider><MemoryRouter><HeaderBar /><Status /></MemoryRouter></GlobalLoadingProvider>);
  expect(await screen.findByRole('dialog', { name: 'Logging in' })).toBeTruthy();
  expect(mocks.login).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mocks.snackbar).toHaveBeenCalledWith(fail ? 'Login failed' : 'Logged in!', expect.anything());
});

test.each([false, true])('cloud saves keep the operation pending until completion (failure: %s)', async fail => {
  let finish!: () => void;
  mocks.save.mockImplementation(() => new Promise<string>((resolve, reject) => {
    finish = () => fail ? reject(new Error('offline')) : resolve('qa');
  }));
  const markClean = vi.fn();
  const { result } = renderHook(() => ({
    save: usePresetSave({ preset: {}, presetName: 'Test', mode: 'cloud', id: 'qa', markClean, setRecentList: vi.fn() }),
    loading: useGlobalLoading(),
  }), { wrapper: GlobalLoadingProvider });
  let saved!: Promise<void>;
  act(() => { saved = result.current.save.save(); });
  expect(result.current.loading.isGlobalLoading).toBe(true);
  expect(result.current.loading.loadingText).toContain('cloud');
  await act(async () => { finish(); await saved; });
  expect(result.current.loading.isGlobalLoading).toBe(false);
  expect(markClean).toHaveBeenCalledTimes(fail ? 0 : 1);
});
