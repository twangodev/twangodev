import type { FlightLogData } from './data';
import { parseFlightLog } from './parse-flight-log';

export async function fetchFlightLog(
	username: string,
	fetchImpl: typeof fetch
): Promise<FlightLogData> {
	const response = await fetchImpl(
		`http://container:8000/v1/users/${encodeURIComponent(username)}/flight-arcs`,
		{ redirect: 'manual', signal: AbortSignal.timeout(25_000) }
	);
	if (!response.ok) throw new Error(`Flight export returned HTTP ${response.status}`);
	const data = (await response.json()) as { meta?: { username?: string; stale?: boolean } };
	if (data?.meta?.username !== username || data.meta.stale !== false) {
		throw new Error('Mismatched or stale flight export');
	}
	return parseFlightLog(data);
}
