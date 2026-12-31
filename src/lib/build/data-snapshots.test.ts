import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchJetplayHistory, fetchJetplayTotal } from '../jetbrains/fetch-downloads';
import { LIBRIVOX_ACTIVITY_FALLBACK } from '../librivox/activity';
import { fetchLibrivoxActivity } from '../librivox/hugging-face';
import { collectDataSnapshots } from './data-snapshots';

vi.mock('../jetbrains/fetch-downloads');
vi.mock('../librivox/hugging-face');

const airport = { lat: 0, lng: 1, iata: 'AAA', city: 'A', country: 'US', name: 'A', count: 1 };
const flights = {
	airports: [airport, { ...airport, iata: 'BBB', lng: 2 }],
	arcs: [{ fromIata: 'AAA', toIata: 'BBB', startLat: 0, startLng: 1, endLat: 0, endLng: 2 }]
};
const activity = { ...LIBRIVOX_ACTIVITY_FALLBACK, revision: 'a'.repeat(40) };
const jetplay = { downloads: 10, series: [{ date: '2026-06-02', downloads: 3 }] };

function publish(history = jetplay.series, log: unknown = flights) {
	vi.stubGlobal('fetch', async (url: URL) => {
		switch (url.pathname) {
			case '/api/jetplay':
				return Response.json({ ...jetplay, series: history });
			case '/api/librivox':
				return Response.json(activity);
			case '/flight-log.json':
				return Response.json(log);
			default:
				throw new Error('Unexpected endpoint');
		}
	});
}

beforeEach(() => {
	publish();
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.mocked(fetchJetplayTotal).mockResolvedValue(20);
	vi.mocked(fetchJetplayHistory).mockResolvedValue(jetplay.series);
	vi.mocked(fetchLibrivoxActivity).mockResolvedValue(activity);
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it('reads backups from the deployment origin when running in CI', async () => {
	vi.stubEnv('WORKER_ORIGIN', 'https://example.workers.dev');
	const fetch = vi.fn(async () => Response.json(activity));
	vi.stubGlobal('fetch', fetch);
	await collectDataSnapshots(async () => flights, 'token');
	expect(fetch).toHaveBeenCalledWith(
		new URL('https://example.workers.dev/api/librivox'),
		expect.objectContaining({ redirect: 'error' })
	);
});

it('publishes only public fields and passes the previous mirror revision to the reader', async () => {
	const files = await collectDataSnapshots(async () => ({ ...flights, meta: 'private' }), 'token');
	expect(fetchJetplayHistory).toHaveBeenCalledWith('token');
	expect(fetchLibrivoxActivity).toHaveBeenCalledWith(fetch, expect.any(Date), activity);
	expect(files).toEqual({
		'api/jetplay': { downloads: 20, series: jetplay.series },
		'api/librivox': activity,
		'flight-log.json': flights
	});
});

it('retains valid published data per source when secrets or upstream data are unavailable', async () => {
	vi.mocked(fetchJetplayHistory).mockRejectedValueOnce(new Error('Missing token'));
	vi.mocked(fetchLibrivoxActivity).mockRejectedValueOnce(new Error('Upstream error'));
	const files = await collectDataSnapshots(async () => ({ airports: [], arcs: [] }));
	expect(files['api/jetplay']).toEqual({ ...jetplay, downloads: 20 });
	expect(files['api/librivox']).toEqual(activity);
	expect(files['flight-log.json']).toEqual(flights);
});

it('keeps new daily points even if the total is unavailable', async () => {
	const series = [...jetplay.series, { date: '2026-06-03', downloads: 2 }];
	vi.mocked(fetchJetplayTotal).mockRejectedValueOnce(new Error('Unavailable'));
	vi.mocked(fetchJetplayHistory).mockResolvedValueOnce(series);
	const files = await collectDataSnapshots(async () => flights);
	expect(files['api/jetplay']).toEqual({ downloads: jetplay.downloads, series });
});

it('stops the build when the only available history or flight data is empty', async () => {
	publish([]);
	vi.mocked(fetchJetplayHistory).mockResolvedValueOnce([]);
	await expect(collectDataSnapshots(async () => flights)).rejects.toThrow('daily history');
	publish(jetplay.series, { arcs: [] });
	await expect(collectDataSnapshots(async () => null)).rejects.toThrow('Invalid flight export');
});

it('preserves the existing chart when the new snapshot has malformed activity windows', async () => {
	const [year] = activity.years;
	vi.mocked(fetchLibrivoxActivity).mockResolvedValueOnce({
		...activity,
		years: [{ ...year, windows: year.weeks.map(() => [[56, 1]]) }]
	});
	const files = await collectDataSnapshots(async () => flights);
	expect(files['api/librivox']).toEqual(activity);
});

it('can build from upstream data when the current site is down', async () => {
	vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
	const files = await collectDataSnapshots(async () => flights, 'token');
	expect(fetchLibrivoxActivity).toHaveBeenCalledWith(fetch, expect.any(Date), undefined);
	expect(files['api/librivox']).toEqual(activity);
});

it('cannot publish an invalid mirror when both copies are unusable', async () => {
	vi.stubGlobal('fetch', async () => Response.json({ years: [] }));
	vi.mocked(fetchLibrivoxActivity).mockRejectedValueOnce(new Error('Upstream error'));
	await expect(collectDataSnapshots(async () => flights)).rejects.toThrow('Upstream error');
});
