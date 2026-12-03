import type { InventoryLayout } from '../hooks/useInventoryLayout';

function localShareOrigin() {
  if (import.meta.env.VITE_LOCAL_ONLY !== 'true') return;
  try {
    const url = new URL(import.meta.env.VITE_CLEAN_EMBED_BASE_URL || '');
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      && url.origin === import.meta.env.VITE_LOCAL_API_ORIGIN && url.pathname === '/'
      && !url.username && !url.password && !url.search && !url.hash) return url.origin;
  } catch { /* An isolated run must never copy a production share URL. */ }
}

// Enable only after real Discord redirect, layout and cache-busting acceptance.
export function cleanEmbedLinksEnabled() {
  return import.meta.env.VITE_CLEAN_EMBED_URLS === 'true'
    && (import.meta.env.VITE_LOCAL_ONLY !== 'true' || Boolean(localShareOrigin()));
}

export function buildShareEmbedLink(id: string, layout: InventoryLayout, revision: string): string {
  if (!/^[a-f0-9]{64}$/.test(revision)) throw new Error('A confirmed publication revision is required');
  const origin = import.meta.env.VITE_LOCAL_ONLY === 'true' ? localShareOrigin() : 'https://presets.pvme.io';
  if (!origin) throw new Error('Local share links require the isolated API origin');
  const url = new URL(origin);
  url.searchParams.set('id', id);
  if (layout === '4x7') url.searchParams.set('layout', layout);
  url.searchParams.set('v', revision.slice(0, 12));
  return url.href;
}
