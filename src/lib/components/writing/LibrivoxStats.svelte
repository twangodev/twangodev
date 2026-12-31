<script module lang="ts">
	import {
		LIBRIVOX_ACTIVITY_FALLBACK,
		type LibrivoxActivitySnapshot
	} from '$lib/librivox/activity';
	import type { AgentText } from '$lib/writing/agent-text';

	const integer = new Intl.NumberFormat('en-US');
	const decimal = new Intl.NumberFormat('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
	function summary(snapshot: LibrivoxActivitySnapshot) {
		return `${integer.format(snapshot.totalBooks)} books, ${integer.format(snapshot.totalSegments)} segments, ${integer.format(Math.floor(snapshot.totalAudioSeconds / 3600))} hours, and ${decimal.format(snapshot.storageBytes / 1_000_000_000_000)} TB as of ${snapshot.generatedAt.slice(0, 10)}`;
	}

	export const agentText: AgentText = () => `**${summary(LIBRIVOX_ACTIVITY_FALLBACK)}**`;
</script>

<script lang="ts">
	import { librivoxActivity } from './live-stats';
</script>

<strong>{summary($librivoxActivity)}</strong>
