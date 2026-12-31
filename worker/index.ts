import { DurableObject } from 'cloudflare:workers';
import { fetchFlightLog } from '../src/lib/flights/fetch-flight-log';
import { fetchJetplayHistory, fetchJetplayTotal } from '../src/lib/jetbrains/fetch-downloads';
import { fetchLibrivoxActivity } from '../src/lib/librivox/hugging-face';
import { SnapshotCache, type Source } from '../src/lib/server/snapshots';

export { default } from '../src/worker';

interface Env {
	JETBRAINS_MARKETPLACE_TOKEN: string;
	FLIGHT_RADAR_USERNAME: string;
}

export class DataRefresh extends DurableObject<Env> {
	private snapshots: SnapshotCache;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		const sql = ctx.storage.sql;
		sql.exec(
			'CREATE TABLE IF NOT EXISTS snapshots (source TEXT PRIMARY KEY, snapshot TEXT NOT NULL)'
		);
		this.snapshots = new SnapshotCache(
			{
				get: (source) =>
					sql
						.exec<{ snapshot: string }>('SELECT snapshot FROM snapshots WHERE source = ?', source)
						.toArray()[0]?.snapshot,
				put: (source, snapshot) =>
					sql.exec('INSERT OR REPLACE INTO snapshots VALUES (?, ?)', source, snapshot)
			},
			{
				downloads: fetchJetplayTotal,
				history: () => fetchJetplayHistory(env.JETBRAINS_MARKETPLACE_TOKEN),
				librivox: (previous) => fetchLibrivoxActivity(fetch, new Date(), previous),
				flights: () => this.fetchFlights()
			}
		);
	}

	async read(key: Source) {
		return this.snapshots.read(key, this.ctx);
	}

	private async fetchFlights() {
		const container = this.ctx.container!;
		if (!container.running) {
			container.start({ image: container.images.exporter, instance: 'lite', enableInternet: true });
		}
		await container.setInactivityTimeout(30_000);
		const port = container.getTcpPort(8000);
		for (let attempt = 0; attempt < 40; attempt++) {
			try {
				const response = await port.fetch('http://container:8000/healthz');
				if (response.ok)
					return fetchFlightLog(this.env.FLIGHT_RADAR_USERNAME, (url, init) =>
						port.fetch(url, init)
					);
			} catch {
				// The container starts before the HTTP listener is ready.
			}
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
		throw new Error('Flight exporter did not start');
	}
}
