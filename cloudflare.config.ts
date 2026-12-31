import { bindings, defineConfig, triggers } from 'cf/config';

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
			ASSETS: bindings.assets(),
			...(!isPreview && { DEPLOY_HOOK_URL: bindings.secret() })
		},
		triggers: isPreview ? [] : [triggers.scheduled({ schedule: '0 */3 * * *' })],
		// Keep the domain switch independent of builds and previews.
		...(mode === 'cutover' && !isPreview && { domains: ['twango.dev'] })
	}
}));
