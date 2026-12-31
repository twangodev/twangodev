import { afterEach, expect, it, vi } from 'vitest';
import worker from './worker';

const env = {
	ASSETS: { fetch: vi.fn() },
	DEPLOY_HOOK_URL: 'https://example.com/private-hook'
};

afterEach(() => vi.unstubAllGlobals());

it('serves incoming requests through assets without triggering a build', async () => {
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);
	const request = new Request('https://twango.dev/refresh', { method: 'POST' });
	const response = new Response(null, { status: 405 });
	env.ASSETS.fetch.mockResolvedValueOnce(response);
	expect(await worker.fetch(request, env)).toBe(response);
	expect(env.ASSETS.fetch).toHaveBeenCalledWith(request);
	expect(fetch).not.toHaveBeenCalled();
});

it('posts to the production deploy hook on schedule', async () => {
	const fetch = vi.fn().mockResolvedValue(new Response());
	vi.stubGlobal('fetch', fetch);
	await worker.scheduled({}, env);
	expect(fetch).toHaveBeenCalledWith(
		env.DEPLOY_HOOK_URL,
		expect.objectContaining({ method: 'POST', redirect: 'error' })
	);
});

it('reports missing or rejected hooks without logging the URL', async () => {
	const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
	vi.stubGlobal('fetch', fetch);
	await expect(worker.scheduled({}, { ASSETS: env.ASSETS })).rejects.toThrow('Missing');
	expect(fetch).not.toHaveBeenCalled();
	await expect(worker.scheduled({}, env)).rejects.toThrow(/^Workers Builds returned HTTP 403$/);
});
