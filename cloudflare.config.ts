import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'twangodev',
		compatibilityDate: '2026-12-01',
		workersDev: true,
		previewUrls: true,
		assets: {
			htmlHandling: 'drop-trailing-slash',
			notFoundHandling: '404-page'
		}
	}
});
