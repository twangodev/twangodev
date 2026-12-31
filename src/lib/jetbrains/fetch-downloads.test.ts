import { afterEach, expect, it, vi } from 'vitest';
import { fetchJetplayHistory, fetchJetplayTotal } from './fetch-downloads';
import { jetplayDailyDownloadsUrl } from './marketplace-downloads';

afterEach(() => vi.unstubAllGlobals());

it('sends the token only to the daily stats endpoint and refuses redirects', async () => {
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json({ downloads: 100 }))
		.mockResolvedValueOnce(Response.json({ data: { serie: [{ name: '2026-06-13', value: 24 }] } }));
	vi.stubGlobal('fetch', fetch);
	expect(await fetchJetplayTotal()).toBe(100);
	expect(await fetchJetplayHistory(' test-token ')).toEqual([
		{ date: '2026-06-13', downloads: 24 }
	]);
	expect(fetch.mock.calls[0][1].headers).toEqual({});
	expect(fetch).toHaveBeenLastCalledWith(
		jetplayDailyDownloadsUrl(),
		expect.objectContaining({
			headers: { Authorization: 'Bearer test-token' },
			redirect: 'manual'
		})
	);
});

it('rejects unusable responses before they replace the cached data', async () => {
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json({ downloads: -1 }))
		.mockResolvedValueOnce(new Response('private details', { status: 401 }))
		.mockResolvedValueOnce(Response.json({ data: { serie: [] } }));
	vi.stubGlobal('fetch', fetch);
	await expect(fetchJetplayHistory('')).rejects.toThrow('Missing');
	expect(fetch).not.toHaveBeenCalled();
	await expect(fetchJetplayTotal()).rejects.toThrow('Invalid download total');
	await expect(fetchJetplayHistory('token')).rejects.toThrow(/^Marketplace returned HTTP 401$/);
	await expect(fetchJetplayHistory('token')).rejects.toThrow('No download history');
});
