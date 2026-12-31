import type { Source } from './lib/server/snapshots';

interface Reader {
	read(key: Source): Promise<unknown>;
}

interface Env {
	ASSETS: { fetch(request: Request): Promise<Response> };
	REFRESH?: { getByName(name: string): Reader };
	PREVIEW?: string;
}

const dataPaths = ['/api/jetplay', '/api/librivox', '/flight-log.json'];

async function load(path: string, reader: Reader) {
	if (path === '/api/jetplay') {
		const [downloads, history] = await Promise.all([
			reader.read('downloads'),
			reader.read('history')
		]);
		return downloads == null && history == null ? null : { downloads, series: history ?? [] };
	}
	return reader.read(path === '/api/librivox' ? 'librivox' : 'flights');
}

export default {
	async fetch(request: Request, env: Env, ctx: { waitUntil(work: Promise<unknown>): void }) {
		const { pathname, origin } = new URL(request.url);
		if (!dataPaths.includes(pathname)) return env.ASSETS.fetch(request);
		if (request.method !== 'GET' && request.method !== 'HEAD') {
			return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
		}

		// Previews only see the same public data as a production visitor.
		if (env.PREVIEW) {
			return fetch('https://twango.dev' + pathname, { method: request.method, redirect: 'manual' });
		}

		try {
			const cache = await caches.open('site-data').catch(() => undefined);
			const url = origin + pathname;
			let response = await cache?.match(url).catch(() => undefined);
			if (!response && env.REFRESH) {
				const result = await load(pathname, env.REFRESH.getByName('site'));
				if (result != null) {
					response = Response.json(result, { headers: { 'Cache-Control': 'public, max-age=60' } });
					if (cache) ctx.waitUntil(cache.put(url, response.clone()));
				}
			}
			if (response) {
				return request.method === 'HEAD' ? new Response(null, response) : response;
			}
		} catch {
			console.error('Snapshot unavailable', pathname);
		}
		return Response.json(
			{ error: 'Data temporarily unavailable' },
			{
				status: 503,
				headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' }
			}
		);
	}
};
