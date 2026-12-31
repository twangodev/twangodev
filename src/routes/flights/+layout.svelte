<script lang="ts">
	import { page } from '$app/state';
	import SEO from '$lib/components/SEO.svelte';
	import { flight } from '$lib/flight.svelte';
	import { breadcrumbSchema } from '$lib/schema';

	let { children } = $props();

	const view = $derived(page.data.flightView);
	const breadcrumbs = $derived([
		{ name: 'Home', url: '/' },
		{ name: 'Flights', url: '/flights' },
		...(view.name ? [{ name: view.name, url: view.path }] : [])
	]);
</script>

<SEO
	title={view.title}
	description={view.description}
	canonical={view.path}
	jsonLd={breadcrumbSchema(breadcrumbs)}
/>

{#if flight.log}
	{@render children()}
{:else}
	<div role="status" class="text-center text-sm text-muted">
		{#if flight.failed}
			Flight log unavailable.
			<button class="cursor-pointer text-accent underline" onclick={() => flight.load()}
				>Try again</button
			>
		{:else}
			Loading flight log…
		{/if}
	</div>
{/if}
