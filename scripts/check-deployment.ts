import assert from 'node:assert/strict';
import { readKeys } from 'openpgp';
import { site } from '../src/lib/config';
import { wkdHash } from '../src/lib/gpg/wkd';

const [origin, expectedCommit] = process.argv.slice(2);
assert(origin, 'Usage: bun scripts/check-deployment.ts <origin> [commit]');

async function get(path: string, type: string, status = 200) {
	const response = await fetch(new URL(path, origin), {
		redirect: 'manual',
		signal: AbortSignal.timeout(40_000)
	});
	assert.equal(response.status, status, `${path} returned ${response.status}, expected ${status}`);
	if (type) {
		const actual = response.headers.get('content-type')?.split(';')[0];
		assert.equal(actual, type, `${path} returned ${actual}, expected ${type}`);
	}
	return response;
}

async function checkText(path: string, type: string, pattern: RegExp, status = 200) {
	const response = await get(path, type, status);
	assert.match(await response.text(), pattern, `Unexpected response at ${path}`);
}

async function page(path: string) {
	const html = await (await get(path, 'text/html')).text();
	assert(html.includes(`rel="canonical" href="${site.url}${path}"`), `Wrong page at ${path}`);
	return html;
}

async function redirect(from: string, to: string) {
	const query = '?a=one&b=two';
	const response = await get(from + query, '', 308);
	const location = response.headers.get('location');
	assert(location, `Missing redirect from ${from}`);
	assert.equal(new URL(location, origin).href, new URL(to + query, origin).href, from);
}

async function checkKeys() {
	const wkd = '/.well-known/openpgpkey';
	const policy = await get(`${wkd}/policy`, 'text/plain');
	assert.equal(policy.headers.get('access-control-allow-origin'), '*');
	assert.equal(await policy.text(), '');

	// The first armored block contains the owner's keys, followed by GitHub's signing keys.
	const keys = await get('/keys.gpg', 'application/pgp-keys');
	assert.equal(keys.headers.get('access-control-allow-origin'), '*');
	const armoredKeys = await keys.text();
	const byHash = new Map<string, Uint8Array>();
	for (const key of await readKeys({ armoredKeys })) {
		for (const user of key.users) {
			const email = user.userID?.email;
			if (email) byHash.set(wkdHash(email.split('@')[0]), key.write());
		}
	}
	assert(byHash.size, 'No WKD entries found in keys.gpg');
	for (const [hash, bytes] of byHash) {
		const response = await get(`${wkd}/hu/${hash}`, 'application/octet-stream');
		assert.equal(response.headers.get('access-control-allow-origin'), '*', hash);
		assert(Buffer.from(await response.arrayBuffer()).equals(bytes), `Wrong WKD key for ${hash}`);
	}
}

const home = await page('/');
const commit = home.match(/github\.com\/twangodev\/twangodev\/commit\/([a-f0-9]+)/)?.[1];
if (expectedCommit)
	assert(commit && expectedCommit.startsWith(commit), `Deployed commit: ${commit}`);
const feed = await (await get('/feed.json', 'application/feed+json')).json();
const article = new URL(feed.items[0].url).pathname;
assert.match(article, /^\/writing\/[^/]+$/);
await Promise.all([
	...['/writing', article, '/experience', '/flights', '/flights/watch', '/security'].map(page),
	redirect('/w', '/writing'),
	redirect('/w/', '/writing'),
	redirect(article.replace('/writing/', '/w/'), article),
	checkKeys(),
	checkText('/atom.xml', 'application/atom+xml', /<entry>/),
	checkText('/rss.xml', 'application/rss+xml', /<item>/),
	checkText('/sitemap.xml', 'application/xml', /<urlset\b/),
	checkText('/install/lfm-cli', 'text/plain', /^#!.*sh\n/),
	checkText('/__missing__/page', 'text/html', /kit\.start\(/, 404)
]);

async function data(path: string) {
	const response = await get(path, 'application/json');
	assert.equal(response.headers.get('cache-control'), 'public, max-age=60', path);
	return response.json();
}

const [log, jetplay, librivox] = await Promise.all([
	data('/flight-log.json'),
	data('/api/jetplay'),
	data('/api/librivox')
]);
assert(log.arcs?.length && log.airports?.length && !log.meta, 'Invalid public flight log');
assert(jetplay.downloads > 0 && Array.isArray(jetplay.series), 'Invalid Jetplay statistics');
assert(librivox.totalBooks > 0 && librivox.years?.length, 'Invalid LibriVox activity');
console.log(
	`${log.arcs.length} flights, ${jetplay.series.length} days of downloads, ${librivox.totalBooks} books`
);
console.log(`Deployment checks passed for ${origin} (${commit ?? 'unknown commit'})`);
