import { bindings, defineConfig, defineContainer, exports } from 'cf/config';

const flights = defineContainer({
	name: 'twangodev-flights',
	schedulingPolicy: 'durable-object',
	images: { exporter: { dockerfile: './containers/flights/Dockerfile' } },
	ssh: { enabled: false }
});

export default defineConfig(({ isPreview, mode }) => ({
	worker: {
		name: 'twangodev',
		compatibilityDate: '2026-12-01',
		...(isPreview && { compatibilityFlags: ['global_fetch_strictly_public'] }),
		entrypoint: isPreview ? './src/worker.ts' : './worker/index.ts',
		workersDev: true,
		previewUrls: true,
		assets: {
			htmlHandling: 'drop-trailing-slash',
			notFoundHandling: '404-page'
		},
		env: {
			ASSETS: bindings.assets(),
			...(isPreview
				? { PREVIEW: bindings.text('true') }
				: {
						REFRESH: bindings.durableObject({ worker: 'twangodev', exportName: 'DataRefresh' }),
						JETBRAINS_MARKETPLACE_TOKEN: bindings.secret(),
						FLIGHT_RADAR_USERNAME: bindings.secret()
					})
		},
		...(!isPreview && {
			exports: { DataRefresh: exports.durableObject({ storage: 'sqlite', container: flights }) }
		}),
		triggers: [],
		...(mode === 'cutover' && !isPreview && { domains: ['twango.dev'] })
	},
	containers: isPreview ? [] : [flights]
}));
