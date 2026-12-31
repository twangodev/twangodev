import { site } from '../config';
import { parseFlightLog } from '../flights/parse-flight-log';
import { fetchJetplayHistory, fetchJetplayTotal } from '../jetbrains/fetch-downloads';
import type { MarketplaceDownloadPoint } from '../jetbrains/marketplace-downloads';
import {
	LIBRIVOX_WEEKS_PER_YEAR,
	LIBRIVOX_WINDOWS_PER_WEEK,
	type LibrivoxActivityYear,
	type LibrivoxActivityBin
} from '../librivox/activity';
import { fetchLibrivoxActivity } from '../librivox/hugging-face';

async function published(path: string): Promise<unknown> {
	const response = await fetch(new URL(path, process.env.WORKER_ORIGIN ?? site.url), {
		redirect: 'error',
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) throw new Error(`Published ${path} returned HTTP ${response.status}`);
	return response.json();
}

function positiveCount(value: number) {
	return Number.isSafeInteger(value) && value > 0;
}

async function jetplaySnapshot(token?: string) {
	function fallback(source: string, error: unknown) {
		const status =
			error instanceof Error && error.message.match(/^Marketplace returned HTTP \d{3}$/);
		console.warn(`Using the published Jetplay ${source}`, status ? status[0] : '');
		return null;
	}

	const [total, history] = await Promise.all([
		fetchJetplayTotal().catch((error) => fallback('download total', error)),
		fetchJetplayHistory(token ?? '').catch((error) => fallback('history', error))
	]);
	if (total && history?.length) return { downloads: total, series: history };

	const previous = (await published('/api/jetplay')) as {
		downloads: number;
		series: MarketplaceDownloadPoint[];
	};
	const downloads = total ?? previous.downloads;
	const series = history?.length ? history : previous.series;
	if (!positiveCount(downloads) || !Array.isArray(series) || !series.length)
		throw new Error('Missing Jetplay total or daily history');
	return {
		downloads,
		series: series.map(({ date, downloads }) => {
			if (
				typeof date !== 'string' ||
				!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
				!Number.isSafeInteger(downloads) ||
				downloads < 0
			)
				throw new Error('Invalid daily download point');
			return { date, downloads };
		})
	};
}

function validBin(bin: LibrivoxActivityBin) {
	if (!Array.isArray(bin) || bin.length !== 2) return false;
	const [index, count] = bin;
	return (
		Number.isSafeInteger(index) &&
		index >= 0 &&
		index < LIBRIVOX_WINDOWS_PER_WEEK &&
		positiveCount(count)
	);
}

function readYear({ year, weeks, windows }: LibrivoxActivityYear) {
	if (
		!positiveCount(year) ||
		!Array.isArray(weeks) ||
		weeks.length !== LIBRIVOX_WEEKS_PER_YEAR ||
		weeks.some((count) => !Number.isSafeInteger(count) || count < 0)
	)
		throw new Error('Invalid LibriVox weekly activity');
	if (
		windows !== undefined &&
		(!Array.isArray(windows) ||
			windows.length !== LIBRIVOX_WEEKS_PER_YEAR ||
			windows.some((bins) => !Array.isArray(bins) || !bins.every(validBin)))
	)
		throw new Error('Invalid LibriVox activity windows');
	return { year, weeks, windows };
}

function readActivity(value: unknown) {
	const data = value as Awaited<ReturnType<typeof fetchLibrivoxActivity>>;
	const { generatedAt, revision, years } = data;
	const { storageBytes, totalAudioSeconds, totalBooks, totalSegments } = data;
	if (
		typeof generatedAt !== 'string' ||
		!Number.isFinite(Date.parse(generatedAt)) ||
		typeof revision !== 'string' ||
		!/^[a-f0-9]{40}$/.test(revision) ||
		![storageBytes, totalAudioSeconds, totalBooks, totalSegments].every(positiveCount) ||
		!Array.isArray(years) ||
		!years.some(({ weeks }) => Array.isArray(weeks) && weeks.some(positiveCount))
	)
		throw new Error('Invalid LibriVox activity');
	return {
		generatedAt,
		revision,
		storageBytes,
		totalAudioSeconds,
		totalBooks,
		totalSegments,
		years: years.map(readYear)
	};
}

async function librivoxSnapshot() {
	const previous = await published('/api/librivox')
		.then(readActivity)
		.catch(() => undefined);
	try {
		return readActivity(await fetchLibrivoxActivity(fetch, new Date(), previous));
	} catch (error) {
		if (!previous) throw error;
		console.warn('Using the published LibriVox activity');
		return previous;
	}
}

async function flightSnapshot(exportFlights: () => Promise<unknown>) {
	try {
		return parseFlightLog(await exportFlights());
	} catch {
		console.warn('Using the published flight log');
		return parseFlightLog(await published('/flight-log.json'));
	}
}

export async function collectDataSnapshots(exportFlights: () => Promise<unknown>, token?: string) {
	const [jetplay, librivox, flights] = await Promise.all([
		jetplaySnapshot(token),
		librivoxSnapshot(),
		flightSnapshot(exportFlights)
	]);
	return { 'api/jetplay': jetplay, 'api/librivox': librivox, 'flight-log.json': flights };
}
