import type { FlightLogData } from '../flights/data';
import type { MarketplaceDownloadPoint } from '../jetbrains/marketplace-downloads';
import type { LibrivoxActivitySnapshot } from '../librivox/activity';

interface Data {
	downloads: number;
	history: MarketplaceDownloadPoint[];
	flights: FlightLogData;
	librivox: LibrivoxActivitySnapshot & { revision: string };
}

export type Source = keyof Data;
type Snapshot<K extends Source> = { value: Data[K] | null; refreshAt: number };
interface SnapshotStore {
	get(key: Source): string | undefined;
	put(key: Source, value: string): void;
}

type Loaders = { [K in Source]: (previous?: Data[K]) => Promise<Data[K]> };
const minute = 60_000;
const refreshInterval = {
	downloads: 15 * minute,
	history: 180 * minute,
	flights: 60 * minute,
	librivox: 180 * minute
};
const retryInterval = 5 * minute;

// One Durable Object owns writes for the site, including requests from different regions.
export class SnapshotCache {
	private pending = new Map<Source, Promise<Data[Source] | null>>();

	constructor(
		private store: SnapshotStore,
		private loaders: Loaders
	) {}

	read<K extends Source>(key: K, ctx: { waitUntil(work: Promise<unknown>): void }) {
		const raw = this.store.get(key);
		const previous: Snapshot<K> | undefined = raw ? JSON.parse(raw) : undefined;
		if (previous && previous.refreshAt > Date.now()) return previous.value;

		let refresh = this.pending.get(key);
		if (!refresh) {
			refresh = this.update(key, previous?.value).finally(() => this.pending.delete(key));
			this.pending.set(key, refresh);
			ctx.waitUntil(refresh);
		}

		return previous?.value ?? refresh;
	}

	private async update<K extends Source>(key: K, previous?: Data[K] | null) {
		let snapshot: Snapshot<K>;
		try {
			const value = await this.loaders[key](previous ?? undefined);
			snapshot = { value, refreshAt: Date.now() + refreshInterval[key] };
		} catch (error) {
			console.warn(`Could not refresh ${key}`, error instanceof Error ? error.name : 'Error');
			snapshot = { value: previous ?? null, refreshAt: Date.now() + retryInterval };
		}
		this.store.put(key, JSON.stringify(snapshot));
		return snapshot.value;
	}
}
