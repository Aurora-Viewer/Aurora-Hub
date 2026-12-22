<script lang="ts">
	import type { Snippet } from 'svelte';

	// One quiet line of short facts, with a dot between them. Each fact is an element of its own:
	// when the line is too long, a fact goes whole to the next line and no dot is left hanging.
	let { children }: { children: Snippet } = $props();
</script>

<div>
	<p>{@render children()}</p>
</div>

<style>
	div {
		/* Sideways only: a link in it can be pressed a little above and below. */
		overflow-x: clip;
	}

	p {
		display: flex;
		flex-wrap: wrap;
		margin-left: -16px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	p > :global(*) {
		position: relative;
		padding-left: 16px;
	}

	/* The first dot of every line falls outside the box. */
	p > :global(*)::before {
		content: '·' / '';
		position: absolute;
		left: 0;
		width: 16px;
		color: var(--text-3);
		text-align: center;
	}
</style>
