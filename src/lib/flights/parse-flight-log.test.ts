import { expect, it } from 'vitest';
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

it('keeps only public globe fields', () => {
	const result = parseFlightLog({
		meta: { username: 'example' },
		airports: [{ ...origin, timezone: 'America/Chicago' }, destination],
		arcs: [{ ...flight, seat: '2A', notes: 'private' }]
	});
	expect(result).toEqual(snapshot);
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
	{ airports: [origin, origin, destination] },
	{ airports: [origin, { ...destination, lat: 200 }] },
	{ airports: [origin, { ...destination, count: -1 }] },
	{ arcs: [] },
	{ arcs: [{ ...flight, fromIata: 'XYZ' }] },
	{ arcs: [{ ...flight, endLng: -23 }] },
	{ arcs: [{ ...flight, depUtc: 'invalid' }] },
	{ arcs: [{ ...flight, arrUtc: '2026-06-01T09:00:00Z' }] }
])('rejects unusable flight exports (%#)', (patch) => {
	expect(() => parseFlightLog({ ...snapshot, ...patch })).toThrow();
});
