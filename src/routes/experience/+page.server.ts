import { hash } from 'node:crypto';
import { getAllExperiences } from '$lib/experience';
import { getAllProjects } from '$lib/projects';
import { extractColorsForEntries } from '$lib/server/extract-color';
import type { TimelineEntry, TimelineHashes } from '$lib/types/timeline';

function shortCommitHash(key: string): string {
	return hash('sha256', key).slice(0, 7);
}

export const load = async () => {
	const experiences: TimelineEntry[] = getAllExperiences().map((data) => ({
		kind: 'experience',
		data
	}));
	const projects: TimelineEntry[] = getAllProjects().map((data) => ({
		kind: 'project',
		data
	}));

	const entries = await extractColorsForEntries([...experiences, ...projects]);
	const hashes: TimelineHashes = { initial: shortCommitHash('initial'), bySlug: {} };
	for (const { data } of entries) {
		hashes.bySlug[data.slug] = data.commits.map((message, index) =>
			shortCommitHash(`${data.slug}:${index}:${message}`)
		);
	}

	return { entries, hashes };
};
