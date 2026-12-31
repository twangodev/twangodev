import { onMount } from 'svelte';
import { bio, type BioOverride } from '$lib/bio.svelte';
import { flight } from '$lib/flight.svelte';
import { buildFlightMapModel } from '$lib/flights/data';

const model = $derived(flight.log && buildFlightMapModel(flight.log));

export function useFlightMap(playbackBio?: () => BioOverride | null) {
	const map = model;
	if (!map) throw new Error('The flight log must load before mounting a globe');
	onMount(() => bio.bind(playbackBio ?? (() => ({ details: map.bioDetails }))));
	return map;
}
