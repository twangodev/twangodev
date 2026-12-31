import { bindings, defineConfig, exports } from 'cf/config';

export default defineConfig(({ mode }) => ({
	worker: {
		name: 'twangodev',
		compatibilityDate: '2026-12-01',
		workersDev: true,
		previewUrls: true,
		...(mode === 'production' && {
			entrypoint: './worker/static.js',
			env: { ASSETS: bindings.assets() },
			exports: { DataRefresh: exports.durableObject({ storage: 'sqlite' }) }
		}),
		assets: {
			htmlHandling: 'drop-trailing-slash',
			notFoundHandling: '404-page'
		}
	}
}));
