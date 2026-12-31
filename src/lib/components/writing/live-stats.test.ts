import { get } from 'svelte/store';
import { afterEach, expect, it, vi } from 'vitest';
import { LIBRIVOX_ACTIVITY_FALLBACK } from '../../librivox/activity';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

it('prerenders both widgets without requesting data', async () => {
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);
	const { jetplayDownloads, librivoxActivity } = await import('./live-stats');
	expect(get(jetplayDownloads)).toEqual({ downloads: null, series: [] });
	expect(get(librivoxActivity)).toEqual(LIBRIVOX_ACTIVITY_FALLBACK);
	expect(fetch).not.toHaveBeenCalled();
});

it('shares the LibriVox request between the summary and the chart', async () => {
	const snapshot = { ...LIBRIVOX_ACTIVITY_FALLBACK, totalBooks: 30000 };
	const fetch = vi.fn().mockResolvedValue(Response.json(snapshot));
	vi.stubGlobal('window', {});
	vi.stubGlobal('fetch', fetch);
	const { librivoxActivity } = await import('./live-stats');
	const summary = vi.fn();
	const chart = vi.fn();
	const stopSummary = librivoxActivity.subscribe(summary);
	const stopChart = librivoxActivity.subscribe(chart);
	expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/librivox', expect.any(Object));
	await vi.waitFor(() => expect(chart).toHaveBeenLastCalledWith(snapshot));
	expect(summary).toHaveBeenLastCalledWith(snapshot);
	const { signal } = fetch.mock.calls[0][1];
	stopSummary();
	expect(signal.aborted).toBe(false);
	stopChart();
	expect(signal.aborted).toBe(true);
});

it('retains the prior Jetplay snapshot if a later visit receives an error', async () => {
	const snapshot = { downloads: 12345, series: [{ date: '2026-09-20', downloads: 34 }] };
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json(snapshot))
		.mockResolvedValueOnce(Response.json({ error: 'Unavailable' }, { status: 503 }));
	vi.stubGlobal('window', {});
	vi.stubGlobal('fetch', fetch);
	const { jetplayDownloads } = await import('./live-stats');
	const first = vi.fn();
	const stop = jetplayDownloads.subscribe(first);
	await vi.waitFor(() => expect(first).toHaveBeenLastCalledWith(snapshot));
	stop();
	const second = vi.fn();
	const unsubscribe = jetplayDownloads.subscribe(second);
	await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
	expect(second).toHaveBeenCalledExactlyOnceWith(snapshot);
	unsubscribe();
});
