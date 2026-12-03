import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { SnackbarProvider } from 'notistack';
import App from '../src/App';
import { PresetMenu } from '../src/components/PresetMenu/PresetMenu';
import reducer from '../src/redux/store/reducers/preset-reducer';
import { EMPTY_SAVED_PRESET } from '../src/schemas/saved-preset-data';

const mocks = vi.hoisted(() => ({ save: vi.fn(), load: vi.fn(), status: vi.fn(), commitNavigation: undefined as undefined | (() => void) }));
vi.mock('react-router-dom', async importActual => {
  const router = await importActual<typeof import('react-router-dom')>();
  return { ...router, useNavigate: () => {
    const navigate = router.useNavigate();
    // Hold the route commit separately from urgent mode/upload state updates,
    // as can happen with transition-enabled router navigation.
    return (path: string) => { mocks.commitNavigation = () => navigate(path); };
  } };
});
vi.mock('../src/storage/CloudPresetStorage', () => ({ CloudPresetStorage: { savePreset: mocks.save, getPreset: mocks.load } }));
vi.mock('../src/api/embed-status', () => ({ getEmbedStatus: mocks.status, getEmbedSourceRevision: () => undefined, rememberEmbedSource: vi.fn() }));
vi.mock('../src/emoji', () => ({ loadEmojis: async () => ({ resolve: (id: string) => id }) }));
vi.mock('../src/auth/AuthContext', () => ({ AuthProvider: ({ children }: any) => children, useAuth: () => ({ isLoggedIn: false }) }));
vi.mock('../src/components/HeaderBar/HeaderBar', () => ({ HeaderBar: () => null }));
vi.mock('../src/components/PresetPage/PresetPage', () => ({ PresetPage: () => <PresetMenu layout="7x4" onLayoutChange={() => {}} /> }));

beforeEach(() => {
  vi.resetAllMocks(); mocks.commitNavigation = undefined;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  localStorage.setItem('preset:browser-only-id', JSON.stringify({ ...EMPTY_SAVED_PRESET, presetName: 'Upload sequence' }));
  mocks.status.mockResolvedValue({ state: 'pending' });
});
afterEach(() => { cleanup(); localStorage.clear(); });

test('refreshing an explicit hash URL keeps its ID despite a stale recent cloud preset', async () => {
  const id = 'explicit-cloud-id', stale = 'stale-cloud-id';
  const previous = window.location.href;
  localStorage.setItem('recentPresets', JSON.stringify([{ presetId: stale, presetName: 'Old session', source: 'cloud' }]));
  mocks.load.mockImplementation(async requested => ({ ...EMPTY_SAVED_PRESET, presetId: requested, presetName: 'Synthetic trial' }));
  try {
    for (let refresh = 0; refresh < 2; refresh++) {
      window.history.replaceState({}, '', `/preset-maker/#/${id}`);
      const store = configureStore({ reducer: { preset: reducer } });
      const view = render(<Provider store={store}><SnackbarProvider><HashRouter><Routes><Route path="/:id" element={<App />} /></Routes></HashRouter></SnackbarProvider></Provider>);
      await waitFor(() => expect(store.getState().preset.presetName).toBe('Synthetic trial'));
      expect(window.location.hash).toBe(`#/${id}`);
      expect(mocks.load).not.toHaveBeenCalledWith(stale);
      view.unmount();
    }
    expect(mocks.load.mock.calls.every(([requested]) => requested === id)).toBe(true);
  } finally { window.history.replaceState({}, '', previous); }
});

test.each(['success', 'save failure', 'load failure'])('readiness uses only the confirmed saved ID through deferred upload/navigation/load (%s)', async outcome => {
  let finishSave!: () => void, finishLoad!: () => void;
  mocks.save.mockImplementation(() => new Promise((resolve, reject) => {
    finishSave = () => outcome === 'save failure' ? reject(new Error('Save failed')) : resolve('saved-cloud-id');
  }));
  mocks.load.mockImplementation(() => new Promise((resolve, reject) => {
    finishLoad = () => outcome === 'load failure'
      ? reject(Object.assign(new Error('Missing preset'), { response: { status: 404 } }))
      : resolve({ ...EMPTY_SAVED_PRESET, presetId: 'saved-cloud-id', presetName: 'Upload sequence' });
  }));
  const store = configureStore({ reducer: { preset: reducer } });
  render(<Provider store={store}><SnackbarProvider><MemoryRouter initialEntries={['/browser-only-id']}><Routes><Route path="/:id" element={<App />} /></Routes></MemoryRouter></SnackbarProvider></Provider>);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Upload to cloud' }));
  const dialog = await screen.findByRole('dialog', { name: 'Upload to Cloud' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Upload to Cloud' }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
  expect(mocks.status).not.toHaveBeenCalled();
  await act(async () => finishSave());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  // Save completion can set cloud mode while the route still has the browser ID.
  expect(mocks.status).not.toHaveBeenCalled();
  if (outcome === 'save failure') {
    expect(mocks.commitNavigation).toBeUndefined(); expect(mocks.load).not.toHaveBeenCalled(); return;
  }
  await act(async () => mocks.commitNavigation!());
  await waitFor(() => expect(mocks.load).toHaveBeenCalledWith('saved-cloud-id'));
  expect(mocks.status).not.toHaveBeenCalled();
  await act(async () => finishLoad());
  if (outcome === 'load failure') {
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mocks.status).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(mocks.status).toHaveBeenCalled());
    expect(mocks.status.mock.calls.every(([id]) => id === 'saved-cloud-id')).toBe(true);
  }
});
