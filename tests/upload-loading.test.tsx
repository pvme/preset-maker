import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SnackbarProvider } from 'notistack';
import App from '../src/App';
import { PresetMenu } from '../src/components/PresetMenu/PresetMenu';
import reducer from '../src/redux/store/reducers/preset-reducer';
import { EMPTY_SAVED_PRESET } from '../src/schemas/saved-preset-data';

const mocks = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('../src/api/upload-preset', () => ({ uploadPreset: mocks.upload }));
vi.mock('../src/components/PresetMenu/usePresetLoader', () => ({ usePresetLoader: () => ({ loadRecent: () => {} }) }));
vi.mock('../src/emoji', () => ({ loadEmojis: async () => ({ resolve: (id: string) => id }) }));
vi.mock('../src/api/embed-status', () => ({ getEmbedStatus: vi.fn().mockResolvedValue({ state: 'pending' }), getEmbedSourceRevision: () => undefined, rememberEmbedSource: vi.fn() }));
vi.mock('../src/auth/AuthContext', () => ({ AuthProvider: ({ children }: any) => children, useAuth: () => ({ isLoggedIn: false }) }));
vi.mock('../src/components/HeaderBar/HeaderBar', () => ({ HeaderBar: () => null }));
vi.mock('../src/components/PresetPage/PresetPage', () => ({ PresetPage: () => <PresetMenu layout="7x4" onLayoutChange={() => {}} /> }));

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });
  localStorage.setItem('preset:local-upload', JSON.stringify({ ...EMPTY_SAVED_PRESET, presetName: 'Upload test' }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

test.each([false, true])('upload stays visibly pending after its menu closes until the request settles (failure: %s)', async fail => {
  let settle!: () => void;
  mocks.upload.mockImplementation(() => new Promise((resolve, reject) => {
    settle = () => fail ? reject(new Error('offline')) : resolve({ id: 'published' });
  }));
  const store = configureStore({ reducer: { preset: reducer } });
  render(<Provider store={store}><SnackbarProvider><MemoryRouter initialEntries={['/local-upload']}><Routes><Route path="/:id" element={<App />} /></Routes></MemoryRouter></SnackbarProvider></Provider>);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Upload to cloud' }));
  const confirmation = await screen.findByRole('dialog', { name: 'Upload to Cloud' });
  expect(screen.queryByRole('menu')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(within(confirmation).getByRole('button', { name: 'Cancel' })));
  expect(document.activeElement?.closest('[aria-hidden="true"]')).toBeNull();
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Upload to Cloud' }));
  const loading = await screen.findByRole('dialog', { name: 'Uploading preset to cloud' });
  expect(within(loading).getByText('Saving your preset online. Please wait…')).toBeTruthy();
  expect(mocks.upload).toHaveBeenCalledTimes(1);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  expect(screen.queryByRole('menu')).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Uploading preset to cloud' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  fireEvent.keyDown(loading, { key: 'Escape', code: 'Escape' });
  expect(screen.getByRole('dialog', { name: 'Uploading preset to cloud' })).toBeTruthy();
  expect(localStorage.getItem('preset:local-upload')).not.toBeNull();
  await act(async () => settle());
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Uploading preset to cloud' })).toBeNull());
  if (fail) {
    expect(localStorage.getItem('preset:local-upload')).not.toBeNull();
    expect(await screen.findByText('Upload failed: offline')).toBeTruthy();
  } else {
    expect(localStorage.getItem('preset:local-upload')).toBeNull();
    expect(await screen.findByText('Uploaded to cloud')).toBeTruthy();
  }
});
