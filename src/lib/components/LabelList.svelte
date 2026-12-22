<script lang="ts">
	import type { Label } from '#lib/labels.ts';

	// The labels of a post, to read.
	let { labels, name }: { labels: Label[]; name: string } = $props();
</script>

<ul aria-label={name}>
	{#each labels as { id, name, colour } (id)}
		<li><span style:background="var(--{colour})" aria-hidden="true"></span>{name}</li>
	{/each}
</ul>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		padding: 0;
		list-style: none;
	}

	li {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	span {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
</style>
