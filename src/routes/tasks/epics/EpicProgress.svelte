<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import { percentOf, type EpicRow } from '#lib/tasks.ts';

	// How far an epic is, in words and as a bar.
	let { epic }: { epic: Pick<EpicRow, 'done' | 'total'> } = $props();
	const i18n = getI18n();
</script>

<div>
	<p>{i18n.t.epics.progress(epic.done, epic.total)}</p>
	{#if epic.total > 0}
		<div class="bar" aria-hidden="true"><div style:width="{percentOf(epic)}%"></div></div>
	{/if}
</div>

<style>
	p {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-variant-numeric: tabular-nums;
	}

	.bar {
		height: 6px;
		margin-top: 6px;
		overflow: hidden;
		border-radius: 3px;
		background: var(--border);
	}

	.bar div {
		height: 100%;
		border-radius: 3px;
		background: var(--violet);
	}
</style>
