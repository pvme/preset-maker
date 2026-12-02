import { configuredBase } from '../utility/embed-link';

export interface EmbedPublisher {
  publisher: 'pages' | 'gcp' | 'filesystem';
  embedBaseUrl: string;
  pagesEmbedBaseUrl: string;
}

let cached: Promise<EmbedPublisher> | undefined;
let expires = 0;

export function getEmbedPublisher(refresh = false): Promise<EmbedPublisher> {
  if (import.meta.env.VITE_LOCAL_ONLY === 'true') return Promise.resolve({
    publisher: 'filesystem', embedBaseUrl: configuredBase, pagesEmbedBaseUrl: configuredBase,
  });
  if (!cached || refresh || Date.now() >= expires) {
    expires = Date.now() + 60000;
    cached = (async () => {
      const url = import.meta.env.VITE_EMBED_PUBLISHER_CONFIG_URL
        || 'https://us-central1-pvmebackend.cloudfunctions.net/embedPublisherConfig';
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (response.status === 404) return { publisher: 'pages' as const, embedBaseUrl: configuredBase, pagesEmbedBaseUrl: configuredBase };
      if (!response.ok) throw new Error('Publisher configuration unavailable');
      const data = await response.json();
      if (!['pages', 'gcp'].includes(data.publisher)) throw new Error('Invalid publisher configuration');
      const selected = data.embedBaseUrl || (data.publisher === 'pages' ? configuredBase : '');
      const pages = data.pagesEmbedBaseUrl || configuredBase;
      for (const value of [selected, pages]) {
        const base = new URL(value);
        if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || !base.pathname.endsWith('/')) throw new Error('Invalid publisher URL');
      }
      return { publisher: data.publisher, embedBaseUrl: selected, pagesEmbedBaseUrl: pages };
    })().catch(error => { cached = undefined; throw error; });
  }
  return cached;
}
