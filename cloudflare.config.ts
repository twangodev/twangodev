import { bindings, defineConfig } from 'cf/config';

export default defineConfig(({ isPreview, mode }) => ({
	worker: {
		name: 'twangodev',
		compatibilityDate: '2026-12-01',
		entrypoint: './src/worker.ts',
		workersDev: true,
		previewUrls: true,
		assets: {
			htmlHandling: 'drop-trailing-slash',
			notFoundHandling: '404-page'
		},
		env: {
			ASSETS: bindings.assets()
		},
		// Keep the domain switch independent of builds and previews.
		...(mode === 'cutover' && !isPreview && { domains: ['twango.dev'] })
	}
}));
