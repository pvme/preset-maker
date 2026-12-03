import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SnackbarProvider } from 'notistack';
import { GlobalLoadingProvider } from '../src/storage/GlobalLoadingContext';
import { PresetLoadProvider } from '../src/storage/PresetLoadContext';
import { PresetMenu } from '../src/components/PresetMenu/PresetMenu';
import reducer from '../src/redux/store/reducers/preset-reducer';

const state = vi.hoisted(() => ({ dirty: false, saving: false, ready: false, error: undefined as string | undefined,
  canEdit: true, embedError: false, mode: 'cloud' as 'cloud' | 'local' }));
vi.mock('../src/components/PresetMenu/usePresetLoader', () => ({ usePresetLoader: () => ({ loadRecent: () => {}, confirmedCloudId: 'qa', loadedPresetId: 'qa' }) }));
vi.mock('../src/components/PresetMenu/usePresetDirtyState', () => ({ usePresetDirtyState: () => ({ isDirty: state.dirty, markClean: () => {} }) }));
vi.mock('../src/components/PresetMenu/usePresetAutosave', () => ({ usePresetAutosave: () => ({ save: async () => {}, saving: state.saving, error: state.error }) }));
vi.mock('../src/components/PresetMenu/useEmbedReadiness', () => ({ useEmbedReadiness: () => ({ ready: state.ready, canRetry: state.embedError }) }));
vi.mock('../src/api/edit-permission', () => ({ useEditPermission: () => state.canEdit }));
vi.mock('../src/storage/StorageModeContext', () => ({ useStorageMode: () => ({ mode: state.mode, setMode: () => {}, isPresetEditable: true }) }));
vi.mock('../src/auth/AuthContext', () => ({ useAuth: () => ({ isLoggedIn: true, username: 'staff' }) }));
vi.mock('../src/emoji', () => ({ loadEmojis: async () => ({ resolve: (id: string) => id }) }));
function Editor() {
  return <Provider store={configureStore({ reducer: { preset: reducer } })}><SnackbarProvider><MemoryRouter initialEntries={['/qa']}>
    <GlobalLoadingProvider><PresetLoadProvider><Routes><Route path="/:id" element={<PresetMenu layout="7x4" onLayoutChange={() => {}} />} /></Routes></PresetLoadProvider></GlobalLoadingProvider>
  </MemoryRouter></SnackbarProvider></Provider>;
}
beforeEach(() => {
  Object.assign(state, { dirty: false, saving: false, ready: false, error: undefined, canEdit: true, embedError: false, mode: 'cloud' });
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });
});
afterEach(() => { cleanup(); localStorage.clear(); });
function button() { return document.querySelector<HTMLButtonElement>('.preset-menu__save-button')!; }
test('Saving and spinner persist through publication and only become Saved when the embed is ready', () => {
  state.saving = true;
  const { rerender } = render(<Editor />);
  expect(within(button()).getByText('Saving')).toBeTruthy(); expect(within(button()).getByRole('progressbar')).toBeTruthy();
  state.saving = false; rerender(<Editor />);
  expect(within(button()).getByText('Saving')).toBeTruthy(); expect(within(button()).getByRole('progressbar')).toBeTruthy();
  state.embedError = true; rerender(<Editor />);
  expect(within(button()).getByText('Saving')).toBeTruthy();
  state.embedError = false; state.ready = true; rerender(<Editor />);
  expect(within(button()).getByText('Saved')).toBeTruthy(); expect(within(button()).queryByRole('progressbar')).toBeNull();
});
test('new edits remain saveable while the previous embed publishes and local saves do not wait for embeds', () => {
  state.dirty = true;
  const { rerender } = render(<Editor />);
  expect(within(button()).getByText('Save')).toBeTruthy(); expect(button().disabled).toBe(false);
  state.dirty = false; state.mode = 'local'; rerender(<Editor />);
  expect(within(button()).getByText('Saved')).toBeTruthy();
});
test.each([
  [{}, 'Your changes are saved and the embed is still publishing; you can continue editing.'],
  [{ saving: true }, 'Your changes are being saved; you can continue editing.'],
  [{ ready: true }, 'Your changes are saved and the latest embed is ready to share.'],
  [{ dirty: true }, 'Your changes are unsaved; click Save now or wait for 30 seconds of inactivity.'],
  [{ dirty: true, canEdit: false }, 'Your changes are unsaved; sign in and wait for cloud editing permission to be confirmed.'],
  [{ dirty: true, error: 'offline' }, 'Saving failed and your changes are still unsaved; click Save to retry.'],
  [{ embedError: true }, 'Your changes are saved, but the embed is not confirmed ready; checks will retry automatically.'],
] as const)('hover describes the current save state (%j)', async (overrides, description) => {
  Object.assign(state, overrides); render(<Editor />);
  fireEvent.mouseOver(button().parentElement!);
  expect((await screen.findByRole('tooltip')).textContent).toBe(description);
});
