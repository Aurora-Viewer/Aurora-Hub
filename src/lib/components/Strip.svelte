<script lang="ts">
	import type { Snippet } from 'svelte';
	import type IconTools from '@tabler/icons-svelte/icons/tools';

	// One line under the header, on every page: something is paused in the whole hub.
	interface Props {
		title: string;
		icon: typeof IconTools;
		words: string;
		/** A button that ends it. */
		children?: Snippet;
	}
	let { title, icon: Icon, words, children }: Props = $props();
</script>

<aside class="box" aria-label={title}>
	<Icon size={18} aria-hidden="true" />
	<p role="status">{words}</p>
	{@render children?.()}
</aside>

<style>
	aside {
		position: relative;
		width: 100%;
		max-width: none;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px 10px;
		padding: 8px var(--header-side);
		border-bottom: 1px solid var(--divider);
		background: var(--amber-soft);
		color: var(--amber);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	aside > :global(svg),
	aside > :global(form) {
		flex: none;
	}

	aside > :global(form .text-link) {
		min-height: 28px;
		padding-block: 2px;
		font-size: 15px;
		line-height: 22px;
	}
</style>
