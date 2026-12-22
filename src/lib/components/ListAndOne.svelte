<script lang="ts">
	import type { Snippet } from 'svelte';

	// A list, and the one that is open beside it. Where there is no room for both, they take turns.
	interface Props {
		/** One is open. */
		open: boolean;
		list: Snippet;
		children: Snippet;
	}
	let { open, list, children }: Props = $props();
</script>

<div class:open>
	<div class="list">{@render list()}</div>
	{@render children()}
</div>

<style>
	.list {
		min-width: 0;
		container-type: inline-size;
	}

	.open {
		display: grid;
		grid-template-columns: 340px minmax(0, 1fr);
		gap: 32px;
		align-items: start;
	}

	@media (max-width: 1000px) {
		.open {
			display: block;
		}

		.open .list {
			display: none;
		}
	}
</style>
