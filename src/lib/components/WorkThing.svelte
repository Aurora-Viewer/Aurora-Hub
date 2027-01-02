<script lang="ts">
	import type { Snippet } from 'svelte';
	import { postAddress, taskAddress } from '#lib/address.ts';
	import ColumnLabel from './ColumnLabel.svelte';
	import { KIND_ICONS } from './looks.ts';
	import StatusLabel from './StatusLabel.svelte';
	import type { EpicItem } from '#lib/tasks.ts';

	// A task, a problem or an idea with where it is, as one line: in an epic, or beside a task it goes
	// with, or one that could be.
	let {
		item,
		narrow = false,
		children
	}: { item: EpicItem; narrow?: boolean; children?: Snippet } = $props();
	const Icon = $derived(KIND_ICONS[item.of === 'task' ? 'task' : item.kind]);
</script>

<div class="thing" class:narrow class:over={item.over}>
	<Icon size={20} aria-hidden="true" />
	<a href={item.of === 'task' ? taskAddress(item.id) : postAddress(item)}>{item.title}</a>
	<span class="state">
		{#if item.of === 'task'}<ColumnLabel column={item.column} />
		{:else}<StatusLabel post={item} />{/if}
	</span>
	<span class="holder">{item.holder}</span>
	<div class="button-place">{@render children?.()}</div>
</div>

<style>
	.thing {
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr) 150px 130px 44px;
		align-items: center;
		gap: 0 12px;
		min-height: 56px;
		padding-block: 6px;
		font-size: 15px;
		line-height: 22px;
	}

	.thing > :global(svg) {
		color: var(--text-3);
	}

	a {
		color: var(--text);
		font-size: 16px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.over a {
		color: var(--text-2);
	}

	.holder {
		color: var(--text-2);
		overflow-wrap: anywhere;
	}

	.narrow {
		grid-template-columns: 20px minmax(0, 1fr) auto;
	}

	.narrow > :global(svg) {
		align-self: start;
		margin-top: 1px;
	}

	.narrow .state {
		grid-area: 2 / 2;
	}

	.narrow .holder {
		display: none;
	}

	.narrow .button-place {
		grid-area: 1 / 3 / 3;
	}

	@media (max-width: 700px) {
		.thing:not(.narrow) {
			grid-template-columns: 20px minmax(0, 1fr) 44px;
		}

		.thing:not(.narrow) > :global(svg) {
			align-self: start;
			margin-top: 1px;
		}

		.state,
		.holder {
			grid-column: 2;
		}

		/* Beside all the lines: it does not push them apart. */
		.thing:not(.narrow) .button-place {
			grid-area: 1 / 3 / span 3;
		}
	}
</style>
