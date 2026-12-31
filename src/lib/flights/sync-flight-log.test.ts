import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));
vi.mock('node:fs', () => ({
	existsSync: vi.fn(),
	statSync: vi.fn(),
	readFileSync: vi.fn(),
	writeFileSync: vi.fn(),
	renameSync: vi.fn(),
	rmSync: vi.fn()
}));

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { syncFlightLog } from './sync-flight-log';

beforeEach(() => {
	vi.unstubAllGlobals();
	vi.resetAllMocks();
	vi.stubEnv('FLIGHT_RADAR_USERNAME', 'twango');
	vi.mocked(statSync).mockReturnValue({ mtimeMs: 0 } as ReturnType<typeof statSync>);
});

async function build() {
	const hook = syncFlightLog().buildStart as (...args: unknown[]) => unknown;
	const warn = vi.fn();
	await hook.call({ warn });
	return warn;
}

it('keeps the saved export when refresh fails', async () => {
	vi.mocked(existsSync).mockReturnValue(true);
	vi.mocked(execFileSync).mockImplementation(() => {
		throw new Error('503');
	});
	expect(await build()).toHaveBeenCalledWith(expect.stringContaining('last successful export'));
	expect(renameSync).not.toHaveBeenCalled();
	expect(rmSync).toHaveBeenCalledWith(expect.stringMatching(/\.tmp$/), { force: true });
});

it('rejects a malformed export before replacing the last successful snapshot', async () => {
	vi.mocked(existsSync).mockReturnValue(true);
	vi.mocked(readFileSync).mockReturnValue('{"arcs":[]}');
	expect(await build()).toHaveBeenCalledWith(expect.stringContaining('last successful export'));
	expect(renameSync).not.toHaveBeenCalled();
});

it('fails if refresh and deployed snapshot recovery fail with no saved export', async () => {
	vi.mocked(existsSync).mockReturnValue(false);
	vi.mocked(execFileSync).mockImplementation(() => {
		throw new Error('503');
	});
	vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
	await expect(build()).rejects.toThrow('missing and could not be generated');
});

it('replaces the saved export only after a successful refresh', async () => {
	vi.mocked(existsSync).mockReturnValue(true);
	vi.mocked(readFileSync).mockReturnValue('{"arcs":[],"airports":[]}');
	expect(await build()).not.toHaveBeenCalled();
	expect(renameSync).toHaveBeenCalledWith(
		expect.stringMatching(/globe-arcs\.json\.tmp$/),
		expect.stringMatching(/globe-arcs\.json$/)
	);
});

it('recovers the snapshot from the deployed build on a cache miss', async () => {
	vi.mocked(existsSync).mockReturnValue(false);
	vi.mocked(execFileSync).mockImplementation(() => {
		throw new Error('503');
	});
	const snapshot = { arcs: [], airports: [] };
	vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot }));
	expect(await build()).toHaveBeenCalledWith(expect.stringContaining('deployed build'));
	expect(writeFileSync).toHaveBeenCalledWith(
		expect.stringMatching(/globe-arcs\.json$/),
		JSON.stringify(snapshot)
	);
});

it('seeds clean preview builds from the public snapshot without invoking uvx', async () => {
	vi.stubEnv('FLIGHT_RADAR_USERNAME', undefined);
	vi.mocked(existsSync).mockReturnValue(false);
	const snapshot = { arcs: [], airports: [] };
	vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot }));
	await build();
	expect(execFileSync).not.toHaveBeenCalled();
	expect(writeFileSync).toHaveBeenCalledWith(
		expect.stringMatching(/globe-arcs\.json$/),
		JSON.stringify(snapshot)
	);
});
