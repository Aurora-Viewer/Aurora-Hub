<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Column } from '#lib/tasks.ts';
	import { COLUMN_LOOKS } from './looks.ts';

	// Where a task is, said like the status of a post: StatusLabel.svelte.
	let { column }: { column: Column } = $props();
	const i18n = getI18n();
	const look = $derived(COLUMN_LOOKS[column]);
	const Icon = $derived(look.icon);
</script>

<span style:color={look.color}>
	<Icon size={16} aria-hidden="true" />{i18n.t.tasks.columns[column]}
</span>

<style>
	span {
		display: inline-flex;
		align-items: flex-start;
		gap: 6px;
		font-weight: 600;
	}

	/* In the middle of the first line, when there are two. */
	span > :global(svg) {
		margin-top: calc((1lh - 16px) / 2);
	}
</style>
