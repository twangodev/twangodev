import devtoolsJson from 'vite-plugin-devtools-json';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import { execSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPostGitDates } from './src/lib/writing/git-dates';

const repositoryRoot = dirname(fileURLToPath(import.meta.url));

function buildWorkspaces(): Plugin {
	return {
		name: 'build-workspaces',
		buildStart() {
			execSync('bun run --filter "cobe" build', { stdio: 'inherit' });
		}
	};
}

function getCommitHash(): string {
	try {
		return execSync('git rev-parse --short HEAD').toString().trim();
	} catch {
		return '';
	}
}

export default defineConfig({
	define: {
		__BUILD_TIME__: JSON.stringify(new Date().toISOString()),
		__COMMIT_HASH__: JSON.stringify(getCommitHash()),
		__POST_GIT_DATES__: JSON.stringify(getPostGitDates(repositoryRoot))
	},
	plugins: [buildWorkspaces(), tailwindcss(), sveltekit(), devtoolsJson()],
	server: {
		proxy: {
			'^/(api/(jetplay|librivox)|flight-log\\.json)$': {
				target: 'https://twango.dev',
				changeOrigin: true,
				headers: { cookie: '', authorization: '' }
			}
		},
		fs: { allow: ['packages'] }
	}
});
