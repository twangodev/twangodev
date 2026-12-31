import { expect, it, vi } from 'vitest';
import { fetchFlightLog } from './fetch-flight-log';
import { parseFlightLog } from './parse-flight-log';

const origin = {
	iata: 'AAA',
	icao: 'KAAA',
	lat: 40,
	lng: -87,
	city: 'First',
	subd: '',
	country: 'US',
	name: 'First Airport',
	count: 1
};
const destination = {
	...origin,
	iata: 'BBB',
	icao: 'KBBB',
	lat: 42,
	lng: -85,
	city: 'Second',
	name: 'Second Airport'
};
const flight = {
	fromIata: 'AAA',
	toIata: 'BBB',
	startLat: 40,
	startLng: -87,
	endLat: 42,
	endLng: -85,
	date: '2026-06-01',
	flightNumber: 'EX123',
	depUtc: '2026-06-01T10:00:00Z'
};
const snapshot = { airports: [origin, destination], arcs: [flight] };
const payload = { ...snapshot, meta: { username: 'example', stale: false } };

it('requests the configured profile and returns only public globe fields', async () => {
	const fetch = vi.fn().mockResolvedValue(
		Response.json({
			...payload,
			airports: [{ ...origin, timezone: 'America/Chicago' }, destination],
			arcs: [{ ...flight, seat: '2A', notes: 'private' }]
		})
	);
	const result = await fetchFlightLog('example', fetch);
	expect(fetch).toHaveBeenCalledWith(
		'http://container:8000/v1/users/example/flight-arcs',
		expect.objectContaining({ redirect: 'manual' })
	);
	expect(result).toEqual(snapshot);
});

it('rejects upstream errors without exposing their response body', async () => {
	const fetch = vi.fn().mockResolvedValue(new Response('details', { status: 503 }));
	await expect(fetchFlightLog('example', fetch)).rejects.toThrow(
		/^Flight export returned HTTP 503$/
	);
});

it('accepts flights without timestamps and flights that cross midnight', () => {
	const unknownTime = { ...flight, depUtc: undefined };
	const overnight = { ...flight, arrUtc: '2026-06-02T03:00:00Z' };
	const log = {
		airports: snapshot.airports.map((airport) => ({ ...airport, count: 2 })),
		arcs: [unknownTime, overnight]
	};
	expect(parseFlightLog(log)).toEqual(log);
});

it.each([
	{ meta: { ...payload.meta, username: 'different' } },
	{ meta: { ...payload.meta, stale: true } },
	{ airports: [origin, origin, destination] },
	{ airports: [origin, { ...destination, lat: 200 }] },
	{ airports: [origin, { ...destination, count: -1 }] },
	{ arcs: [] },
	{ arcs: [{ ...flight, fromIata: 'XYZ' }] },
	{ arcs: [{ ...flight, endLng: -23 }] },
	{ arcs: [{ ...flight, depUtc: 'invalid' }] },
	{ arcs: [{ ...flight, arrUtc: '2026-06-01T09:00:00Z' }] }
])('rejects unusable snapshots before they replace cached data (%#)', async (patch) => {
	const fetch = vi.fn().mockResolvedValue(Response.json({ ...payload, ...patch }));
	await expect(fetchFlightLog('example', fetch)).rejects.toThrow();
});
