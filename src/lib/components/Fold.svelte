<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';

	// One line of a long list, that opens in place. It works without JavaScript, and an address that
	// ends with "#" and its id opens it.
	interface Props {
		id?: string;
		/** Of the lines with the same name, one is open at a time. */
		name?: string;
		title: Snippet;
		children: Snippet;
	}
	let { id, name, title, children }: Props = $props();
</script>

<details {name}>
	<summary>
		<span class="title">{@render title()}</span>
		<IconChevron size={20} aria-hidden="true" />
	</summary>
	<div class="inside" {id}>{@render children()}</div>
</details>

<style>
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 52px;
		padding-block: 12px;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary > :global(svg) {
		flex: none;
		color: var(--text-3);
		transition: rotate 0.12s;
	}

	[open] summary > :global(svg) {
		rotate: 180deg;
	}

	.title {
		min-width: 0;
		font-weight: 600;
	}

	.inside {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-bottom: 24px;
		color: var(--text-2);
		/* Under the header, when an address leads here. */
		scroll-margin-top: 160px;
	}

	@media (prefers-reduced-motion: reduce) {
		summary > :global(svg) {
			transition: none;
		}
	}
</style>
