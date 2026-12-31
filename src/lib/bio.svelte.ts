export interface BioDetail {
	label: string;
	value: string;
	annotation?: string;
}

export interface BioRouteHeading {
	from: string;
	to: string;
}

export interface BioOverride {
	heading?: string;
	headingRoute?: BioRouteHeading;
	description?: string;
	details?: BioDetail[];
	handwriting?: string[];
}

class BioState {
	#read = $state<(() => BioOverride | null) | null>(null);

	get override(): BioOverride | null {
		return this.#read?.() ?? null;
	}

	bind(read: () => BioOverride | null) {
		this.#read = read;
		return () => {
			if (this.#read === read) this.#read = null;
		};
	}
}

export const bio = new BioState();
