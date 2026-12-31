import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { collectDataSnapshots } from '../src/lib/build/data-snapshots';

const { JETBRAINS_MARKETPLACE_TOKEN, ...env } = process.env;
const username = env.FLIGHT_RADAR_USERNAME?.trim();

async function exportFlights() {
	if (!username) throw new Error('Missing flight profile');
	const { stdout } = await promisify(execFile)('uvx', ['mfr24@0.1.0', 'export', username], {
		env,
		timeout: 180_000
	});
	return JSON.parse(stdout);
}

const snapshots = await collectDataSnapshots(exportFlights, JETBRAINS_MARKETPLACE_TOKEN);
await mkdir('build/api', { recursive: true });
for (const [path, data] of Object.entries(snapshots)) {
	await writeFile(`build/${path}`, JSON.stringify(data));
}
