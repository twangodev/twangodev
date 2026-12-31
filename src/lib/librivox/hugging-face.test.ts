import { describe, expect, it, vi } from 'vitest';
import {
	fetchLibrivoxActivity,
	huggingFaceBookShardUrl,
	huggingFaceBooksTreeUrl,
	huggingFaceDatasetUrl,
	huggingFaceSyncStateUrl,
	parseHuggingFaceDatasetRevision,
	parseHuggingFaceBookShards,
	parseLibrivoxRepositoryStats
} from './hugging-face';

describe('Hugging Face LibriVox source', () => {
	it('points at the mirror book indexes', () => {
		expect(huggingFaceDatasetUrl()).toBe(
			'https://huggingface.co/api/datasets/twangodev/librivox-mirror?expand[]=sha&expand[]=lastModified&expand[]=usedStorage'
		);
		expect(huggingFaceBooksTreeUrl()).toBe(
			'https://huggingface.co/api/datasets/twangodev/librivox-mirror/tree/main/metadata/books'
		);
		expect(huggingFaceBookShardUrl('metadata/books/002.parquet', 'abc123')).toBe(
			'https://huggingface.co/datasets/twangodev/librivox-mirror/resolve/abc123/metadata/books/002.parquet'
		);
		expect(huggingFaceSyncStateUrl('abc123')).toBe(
			'https://huggingface.co/datasets/twangodev/librivox-mirror/resolve/abc123/state/sync.json'
		);
	});

	it('validates the dataset revision used to pin every shard read', () => {
		expect(
			parseHuggingFaceDatasetRevision({
				sha: 'fc4759bf04378b29f8643e4bc0a73ee0f16071eb',
				lastModified: '2026-09-01T16:19:00.000Z',
				usedStorage: 7_579_909_966_450
			})
		).toEqual({
			sha: 'fc4759bf04378b29f8643e4bc0a73ee0f16071eb',
			lastModified: '2026-09-01T16:19:00.000Z',
			usedStorage: 7_579_909_966_450
		});
		expect(() => parseHuggingFaceDatasetRevision({ sha: 'main' })).toThrow();
	});

	it('derives repository totals from the versioned sync state', () => {
		expect(
			parseLibrivoxRepositoryStats({
				published_books: 21_644,
				published_sections: 491_026,
				audio_seconds_by_language: { English: 100, French: 25 }
			})
		).toEqual({ totalAudioSeconds: 125, totalBooks: 21_644, totalSegments: 491_026 });
		expect(() =>
			parseLibrivoxRepositoryStats({
				published_books: 1,
				published_sections: 1,
				audio_seconds_by_language: { English: -1 }
			})
		).toThrow();
	});

	it('validates and sorts Parquet shard entries', () => {
		expect(
			parseHuggingFaceBookShards([
				{ type: 'file', path: 'metadata/books/010.parquet', size: 200 },
				{ type: 'directory', path: 'metadata/books/nope', size: 10 },
				{ type: 'file', path: 'metadata/sections/001.parquet', size: 300 },
				{ type: 'file', path: 'metadata/books/002.parquet', size: 100 }
			])
		).toEqual([
			{ path: 'metadata/books/002.parquet', size: 100 },
			{ path: 'metadata/books/010.parquet', size: 200 }
		]);
	});

	it('rejects a tree without book shards', () => {
		expect(() => parseHuggingFaceBookShards({})).toThrow();
		expect(() => parseHuggingFaceBookShards([])).toThrow();
	});
});

describe('Refreshing LibriVox activity', () => {
	const revision = {
		sha: 'fc4759bf04378b29f8643e4bc0a73ee0f16071eb',
		lastModified: '2026-09-01T16:19:00.000Z',
		usedStorage: 7_579_909_966_450
	};
	const snapshot = {
		revision: revision.sha,
		generatedAt: '2026-09-01T16:20:00.000Z',
		totalAudioSeconds: 100,
		totalBooks: 5,
		totalSegments: 10,
		storageBytes: 7_000_000_000_000,
		years: [{ year: 2026, weeks: [10] }]
	};

	it('only checks the revision when the cached activity is current', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(revision));
		const refreshed = await fetchLibrivoxActivity(fetch, new Date('2026-09-02'), snapshot);
		expect(fetch).toHaveBeenCalledExactlyOnceWith(huggingFaceDatasetUrl(), {
			signal: expect.any(AbortSignal)
		});
		expect(refreshed).toEqual({ ...snapshot, storageBytes: revision.usedStorage });
	});

	it.each([
		['changed revision', '2026-09-02', '0'.repeat(40)],
		['new calendar year', '2027-01-01', revision.sha]
	])('reads pinned shards for a %s and rejects partial data', async (_, date, sha) => {
		const fetch = vi
			.fn<typeof globalThis.fetch>()
			.mockResolvedValueOnce(Response.json({ ...revision, sha }))
			.mockResolvedValueOnce(new Response(null, { status: 503 }))
			.mockResolvedValueOnce(Response.json({}));
		await expect(fetchLibrivoxActivity(fetch, new Date(date), snapshot)).rejects.toThrow(
			'Hugging Face tree returned HTTP 503'
		);
		expect(fetch.mock.calls.map(([url]) => url)).toEqual([
			huggingFaceDatasetUrl(),
			huggingFaceBooksTreeUrl(sha),
			huggingFaceSyncStateUrl(sha)
		]);
	});
});
