import type { InventoryLayout } from '../hooks/useInventoryLayout';

// Enable only after real Discord redirect, layout and cache-busting acceptance.
export function cleanEmbedLinksEnabled() {
  return import.meta.env.VITE_CLEAN_EMBED_URLS === 'true' && import.meta.env.VITE_LOCAL_ONLY !== 'true';
}

export function buildShareEmbedLink(id: string, layout: InventoryLayout, revision: string): string {
  if (!/^[a-f0-9]{64}$/.test(revision)) throw new Error('A confirmed publication revision is required');
  const url = new URL('https://presets.pvme.io/');
  url.searchParams.set('id', id);
  if (layout === '4x7') url.searchParams.set('layout', layout);
  url.searchParams.set('v', revision.slice(0, 12));
  return url.href;
}
