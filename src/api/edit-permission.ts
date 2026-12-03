import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuth } from '../utility/firebase-init';
import { FunctionURLs } from './function-urls';
import { getDevHeaders } from './get-headers';

export function useEditPermission(id: string | undefined, account: string | null | undefined, enabled: boolean) {
  const key = JSON.stringify([id, account, enabled]);
  const [confirmed, setConfirmed] = useState<string>();
  useEffect(() => {
    if (!id || !account || !enabled) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const token = await getAuth().currentUser?.getIdToken();
        if (!token) return;
        const { data } = await axios.get(FunctionURLs.getPreset, {
          params: { id, editPermission: 'true' }, signal: controller.signal,
          headers: { ...getDevHeaders(), Authorization: `Bearer ${token}` }, timeout: 15000,
        });
        if (!controller.signal.aborted && data.canEdit === true && data.guardedUpdates === true) setConfirmed(key);
      } catch { /* Remain read-only for autosave until the server confirms permission. */ }
    })();
    return () => controller.abort();
  }, [key, id, account, enabled]);
  return confirmed === key;
}
