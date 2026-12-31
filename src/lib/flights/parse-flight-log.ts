import type { FlightLogData, RawAirport, RawFlightArc } from './data';

function readAirport(airport: RawAirport): RawAirport {
	const { lat, lng, iata, icao, city, subd, country, name, count } = airport;
	if (
		!Number.isFinite(lat) ||
		Math.abs(lat) > 90 ||
		!Number.isFinite(lng) ||
		Math.abs(lng) > 180 ||
		typeof iata !== 'string' ||
		!/^[A-Z0-9]{3}$/.test(iata) ||
		![city, country, name].every((field) => typeof field === 'string') ||
		[icao, subd].some((field) => field !== undefined && typeof field !== 'string') ||
		!Number.isSafeInteger(count) ||
		count <= 0
	) {
		throw new Error('Invalid airport in flight export');
	}
	return { lat, lng, iata, icao, city, subd, name, country, count };
}

function readArc(arc: RawFlightArc, airports: Map<string, RawAirport>): RawFlightArc {
	const {
		startLat,
		startLng,
		endLat,
		endLng,
		fromIata,
		toIata,
		date,
		flightNumber,
		depUtc,
		arrUtc
	} = arc;
	const origin = fromIata && airports.get(fromIata);
	const destination = toIata && airports.get(toIata);
	if (
		!origin ||
		!destination ||
		startLat !== origin.lat ||
		startLng !== origin.lng ||
		endLat !== destination.lat ||
		endLng !== destination.lng ||
		(flightNumber !== undefined && typeof flightNumber !== 'string') ||
		[date, depUtc, arrUtc].some(
			(time) =>
				time !== undefined && (typeof time !== 'string' || !Number.isFinite(Date.parse(time)))
		) ||
		(arrUtc && depUtc && Date.parse(arrUtc) <= Date.parse(depUtc))
	) {
		throw new Error('Invalid route in flight export');
	}
	return {
		startLat,
		startLng,
		endLat,
		endLng,
		fromIata,
		toIata,
		date,
		flightNumber,
		depUtc,
		arrUtc
	};
}

export function parseFlightLog(value: unknown): FlightLogData {
	const data = value as FlightLogData;
	if (!Array.isArray(data?.airports) || !Array.isArray(data.arcs) || !data.arcs.length) {
		throw new Error('Invalid flight export');
	}

	const airports = data.airports.map(readAirport);
	const byIata = new Map(airports.map((airport) => [airport.iata, airport]));
	if (byIata.size !== airports.length) throw new Error('Duplicate airport in flight export');
	const arcs = data.arcs.map((arc) => readArc(arc, byIata));
	return { arcs, airports };
}
