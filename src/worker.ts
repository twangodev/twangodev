interface Env {
	ASSETS: { fetch(request: Request): Promise<Response> };
	DEPLOY_HOOK_URL?: string;
}

export default {
	fetch(request: Request, env: Env) {
		return env.ASSETS.fetch(request);
	},

	async scheduled(_event: unknown, env: Env) {
		if (!env.DEPLOY_HOOK_URL) throw new Error('Missing Workers Builds deploy hook');
		const response = await fetch(env.DEPLOY_HOOK_URL, {
			method: 'POST',
			redirect: 'error',
			signal: AbortSignal.timeout(30_000)
		});
		if (!response.ok) throw new Error(`Workers Builds returned HTTP ${response.status}`);
	}
};
