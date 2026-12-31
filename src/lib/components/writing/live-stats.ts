import { readable } from 'svelte/store';
import type { MarketplaceDownloadPoint } from '../../jetbrains/marketplace-downloads';
import { LIBRIVOX_ACTIVITY_FALLBACK } from '../../librivox/activity';

interface JetplayDownloads {
	downloads: number | null;
	series: MarketplaceDownloadPoint[];
}

function liveStats<T>(url: string, fallback: T) {
	return readable(fallback, (set) => {
		if (typeof window === 'undefined') return;
		const controller = new AbortController();
		const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);

		async function refresh() {
			const response = await fetch(url, { signal });
			if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
				return;
			const snapshot: T = await response.json();
			if (!signal.aborted) set(snapshot);
		}

		void refresh().catch(() => {
			if (!controller.signal.aborted) console.warn(`Unable to refresh ${url}`);
		});
		return () => controller.abort();
	});
}

export const librivoxActivity = liveStats('/api/librivox', LIBRIVOX_ACTIVITY_FALLBACK);
export const jetplayDownloads = liveStats<JetplayDownloads>('/api/jetplay', {
	downloads: null,
	series: []
});
