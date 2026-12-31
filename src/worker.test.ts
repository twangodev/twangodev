import { afterEach, expect, it, vi } from 'vitest';
import worker from './worker';

afterEach(() => vi.unstubAllGlobals());

function setup() {
	const cache = {
		match: vi.fn().mockResolvedValue(undefined),
		put: vi.fn().mockResolvedValue(undefined)
	};
	vi.stubGlobal('caches', { open: async () => cache });
	const read = vi.fn();
	const env = {
		ASSETS: { fetch: vi.fn() },
		REFRESH: { getByName: vi.fn(() => ({ read })) },
		PREVIEW: ''
	};
	const ctx = { waitUntil: vi.fn() };
	const serve = (path: string, init?: RequestInit) =>
		worker.fetch(new Request('https://twango.dev' + path, init), env, ctx);
	return { cache, read, env, ctx, serve };
}

it('keeps ordinary assets and unrelated requests out of the data endpoints', async () => {
	const { env, read, serve } = setup();
	const asset = new Response('writing');
	env.ASSETS.fetch.mockResolvedValueOnce(asset);
	expect(await serve('/writing')).toBe(asset);
	expect((await serve('/api/jetplay', { method: 'POST' })).status).toBe(405);
	expect(read).not.toHaveBeenCalled();
	expect(worker).not.toHaveProperty('scheduled');
});

it('caches public data without fragmenting on query strings and responds to HEAD', async () => {
	const { cache, ctx, serve, read } = setup();
	read.mockResolvedValueOnce(20000).mockResolvedValueOnce(null);
	const response = await serve('/api/jetplay?refresh=1');
	expect(response.headers.get('cache-control')).toBe('public, max-age=60');
	expect(await response.json()).toEqual({ downloads: 20000, series: [] });
	expect(cache.put).toHaveBeenCalledWith('https://twango.dev/api/jetplay', expect.any(Response));
	expect(ctx.waitUntil).toHaveBeenCalledOnce();
	cache.match.mockResolvedValueOnce(cache.put.mock.calls[0][1]);
	const head = await serve('/api/jetplay', { method: 'HEAD' });
	expect(head.status).toBe(200);
	expect(await head.text()).toBe('');
	expect(read).toHaveBeenCalledTimes(2);
});

it('serves only the requested dataset, without caching failed responses', async () => {
	const { read, cache, serve } = setup();
	read.mockResolvedValueOnce(null);
	const unavailable = await serve('/flight-log.json');
	expect(unavailable.status).toBe(503);
	expect(unavailable.headers.get('cache-control')).toBe('no-store');
	expect(cache.put).not.toHaveBeenCalled();
	read.mockResolvedValueOnce({ totalBooks: 10 });
	expect(await (await serve('/api/librivox')).json()).toEqual({ totalBooks: 10 });
	expect(read.mock.calls).toEqual([['flights'], ['librivox']]);
});

it('can serve a saved snapshot if the HTTP cache is unavailable', async () => {
	const { cache, read, serve } = setup();
	cache.match.mockRejectedValueOnce(new Error('Cache lookup failed'));
	read.mockResolvedValueOnce({ totalBooks: 10 });
	expect((await serve('/api/librivox')).status).toBe(200);
});

it('only forwards fixed public paths from previews without credentials or query parameters', async () => {
	const { env, read, serve } = setup();
	env.PREVIEW = 'true';
	const fetch = vi.fn().mockResolvedValue(new Response('[]'));
	vi.stubGlobal('fetch', fetch);
	await serve('/api/jetplay?plugin=1', { headers: { authorization: 'test', cookie: 'sample' } });
	expect(fetch).toHaveBeenCalledWith('https://twango.dev/api/jetplay', {
		method: 'GET',
		redirect: 'manual'
	});
	expect(read).not.toHaveBeenCalled();
});
