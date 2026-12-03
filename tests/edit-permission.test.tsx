import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useEditPermission } from '../src/api/edit-permission';
const mocks = vi.hoisted(() => ({ get: vi.fn(), token: vi.fn() }));
vi.mock('axios', () => ({ default: { get: mocks.get } }));
vi.mock('../src/utility/firebase-init', () => ({ getAuth: () => ({ currentUser: { getIdToken: mocks.token } }) }));
vi.mock('../src/api/get-headers', () => ({ getDevHeaders: () => ({}) }));
beforeEach(() => { mocks.token.mockResolvedValue('token'); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });
test('login alone or a legacy backend response cannot enable autosaving', async () => {
  mocks.get.mockResolvedValue({ data: { presetName: 'Legacy response' } });
  const { result } = renderHook(() => useEditPermission('id', 'staff', true));
  await act(async () => {}); expect(result.current).toBe(false);
});
test('server confirmation applies only to the exact preset and account that requested it', async () => {
  mocks.get.mockResolvedValue({ data: { canEdit: true, guardedUpdates: true } });
  const { result, rerender } = renderHook(({ account }) => useEditPermission('id', account, true), { initialProps: { account: 'first' } });
  await act(async () => {}); expect(result.current).toBe(true);
  mocks.get.mockImplementation(() => new Promise(() => {}));
  rerender({ account: 'second' }); expect(result.current).toBe(false);
});
