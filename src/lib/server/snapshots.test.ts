import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SnapshotCache } from './snapshots';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

function setup() {
	const records = new Map<string, string>();
	const store = {
		get: (key: string) => records.get(key),
		put: (key: string, value: string) => records.set(key, value)
	};
	const loaders = {
		downloads: vi.fn().mockResolvedValue(100),
		history: vi.fn().mockResolvedValue([{ date: '2026-12-01', downloads: 5 }]),
		flights: vi.fn().mockResolvedValue({ arcs: [], airports: [] }),
		librivox: vi.fn().mockResolvedValue({ revision: 'first' })
	};
	const tasks: Promise<unknown>[] = [];
	const ctx = { waitUntil: (task: Promise<unknown>) => tasks.push(task) };
	const cache = new SnapshotCache(store, loaders);
	return { cache, ctx, loaders, store, settle: () => Promise.all(tasks) };
}

it('shares a cold request, returns saved data immediately when stale and coalesces refreshes', async () => {
	const { cache, ctx, loaders, settle } = setup();
	const first = cache.read('downloads', ctx);
	expect(cache.read('downloads', ctx)).toBe(first);
	expect(await first).toBe(100);
	expect(loaders.downloads).toHaveBeenCalledOnce();

	vi.advanceTimersByTime(15 * 60_000);
	loaders.downloads.mockResolvedValueOnce(200);
	expect(cache.read('downloads', ctx)).toBe(100);
	expect(cache.read('downloads', ctx)).toBe(100);
	await settle();
	expect(loaders.downloads).toHaveBeenCalledTimes(2);
	expect(cache.read('downloads', ctx)).toBe(200);
});

it('persists successful snapshots across restarts and backs off after upstream errors', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	const { cache, ctx, loaders, store, settle } = setup();
	await cache.read('downloads', ctx);
	const restarted = new SnapshotCache(store, loaders);
	vi.advanceTimersByTime(15 * 60_000);
	loaders.downloads.mockRejectedValueOnce(new Error('upstream unavailable'));
	expect(restarted.read('downloads', ctx)).toBe(100);
	await settle();
	vi.advanceTimersByTime(4 * 60_000);
	expect(restarted.read('downloads', ctx)).toBe(100);
	expect(loaders.downloads).toHaveBeenCalledTimes(2);
	vi.advanceTimersByTime(60_000);
	expect(restarted.read('downloads', ctx)).toBe(100);
	expect(loaders.downloads).toHaveBeenCalledTimes(3);
});

it('expires sources independently and passes prior mirror metadata into the next refresh', async () => {
	const { cache, ctx, loaders, settle } = setup();
	for (const key of ['history', 'flights', 'librivox'] as const) await cache.read(key, ctx);
	vi.advanceTimersByTime(60 * 60_000);
	for (const key of ['history', 'flights', 'librivox'] as const) cache.read(key, ctx);
	await settle();
	expect(loaders.flights).toHaveBeenCalledTimes(2);
	expect(loaders.history).toHaveBeenCalledOnce();
	expect(loaders.librivox).toHaveBeenCalledOnce();
	vi.advanceTimersByTime(120 * 60_000);
	cache.read('librivox', ctx);
	expect(loaders.librivox).toHaveBeenLastCalledWith({ revision: 'first' });
});

it('backs off on an empty cache when an upstream is unavailable', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	const { cache, ctx, loaders } = setup();
	loaders.history.mockRejectedValueOnce(new Error('no token'));
	expect(await cache.read('history', ctx)).toBeNull();
	expect(await cache.read('history', ctx)).toBeNull();
	expect(loaders.history).toHaveBeenCalledOnce();
	vi.advanceTimersByTime(5 * 60_000);
	expect(await cache.read('history', ctx)).toHaveLength(1);
});
