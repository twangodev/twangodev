import { DurableObject } from 'cloudflare:workers';

// Cloudflare requires this export while the old snapshot namespace is retained.
export class DataRefresh extends DurableObject {}

export default {
	fetch(request, env) {
		return env.ASSETS.fetch(request);
	}
};
