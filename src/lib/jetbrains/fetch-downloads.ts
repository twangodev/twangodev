import {
	JETPLAY_PLUGIN_ID,
	jetplayDailyDownloadsUrl,
	parseMarketplaceDownloadSeries
} from './marketplace-downloads';

async function request(url: string, token?: string) {
	const response = await fetch(url, {
		redirect: 'manual',
		signal: AbortSignal.timeout(8_000),
		headers: token ? { Authorization: `Bearer ${token}` } : {}
	});
	if (!response.ok) throw new Error(`Marketplace returned HTTP ${response.status}`);
	return response.json();
}

export async function fetchJetplayTotal(): Promise<number> {
	const { downloads } = (await request(
		`https://plugins.jetbrains.com/api/plugins/${JETPLAY_PLUGIN_ID}`
	)) as { downloads?: unknown };
	if (typeof downloads !== 'number' || !Number.isSafeInteger(downloads) || downloads <= 0)
		throw new Error('Invalid download total');
	return downloads;
}

export async function fetchJetplayHistory(token: string) {
	if (!token?.trim()) throw new Error('Missing Marketplace token');
	const series = parseMarketplaceDownloadSeries(
		await request(jetplayDailyDownloadsUrl(), token.trim())
	);
	if (!series.length) throw new Error('No download history');
	return series;
}
