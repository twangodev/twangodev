import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/** The gitignored flight log, co-located with the code that imports it. */
const FLIGHT_LOG_PATH = fileURLToPath(new URL('./globe-arcs.json', import.meta.url));
// Matches the CI rebuild cadence; a fresher file is never regenerated.
const FLIGHT_LOG_MAX_AGE_MS = 3 * 60 * 60 * 1000;

function validateSnapshot(snapshot: { arcs?: unknown; airports?: unknown }) {
	if (!Array.isArray(snapshot?.arcs) || !Array.isArray(snapshot?.airports)) {
		throw new Error('Unsupported flight log format');
	}
}

/**
 * Regenerates the flight log before anything imports it. Needs
 * FLIGHT_RADAR_USERNAME and uv; without them an existing file is used as-is,
 * and only a missing file is a hard error.
 */
export function syncFlightLog(): Plugin {
	return {
		name: 'sync-flight-log',
		async buildStart() {
			const fresh =
				existsSync(FLIGHT_LOG_PATH) &&
				Date.now() - statSync(FLIGHT_LOG_PATH).mtimeMs < FLIGHT_LOG_MAX_AGE_MS;
			if (fresh) return;

			const username = process.env.FLIGHT_RADAR_USERNAME;
			if (username) {
				const temporaryPath = `${FLIGHT_LOG_PATH}.tmp`;
				try {
					execFileSync('uvx', ['mfr24@0.1.0', 'export', username, '-o', temporaryPath], {
						stdio: 'inherit',
						timeout: 180_000
					});
					validateSnapshot(JSON.parse(readFileSync(temporaryPath, 'utf8')));
					renameSync(temporaryPath, FLIGHT_LOG_PATH);
					return;
				} catch {
					if (existsSync(FLIGHT_LOG_PATH)) {
						this.warn(
							'Flight log export failed; using the last successful export. Flight data may be outdated. See the exporter output above for the cause.'
						);
					}
				} finally {
					rmSync(temporaryPath, { force: true });
				}
			}

			if (!existsSync(FLIGHT_LOG_PATH)) {
				try {
					const response = await fetch('https://twango.dev/flight-log.json', {
						signal: AbortSignal.timeout(30_000),
						cache: 'no-store'
					});
					if (!response.ok) throw new Error(`HTTP ${response.status}`);
					const snapshot = await response.json();
					validateSnapshot(snapshot);
					writeFileSync(FLIGHT_LOG_PATH, JSON.stringify(snapshot));
					this.warn(
						'Flight log refresh unavailable; using the snapshot from the deployed build. Flight data may be outdated.'
					);
					return;
				} catch (error) {
					this.warn(`Could not recover the deployed flight snapshot: ${String(error)}`);
				}
				throw new Error(
					`${FLIGHT_LOG_PATH} is missing and could not be generated. ` +
						'Set FLIGHT_RADAR_USERNAME (and install uv) or provide the file manually.'
				);
			}
			if (!username) {
				this.warn(
					'FLIGHT_RADAR_USERNAME is not set; using the last successful flight export as-is.'
				);
			}
		},
		generateBundle() {
			this.emitFile({
				type: 'asset',
				fileName: 'flight-log.json',
				source: readFileSync(FLIGHT_LOG_PATH, 'utf8')
			});
		}
	};
}
