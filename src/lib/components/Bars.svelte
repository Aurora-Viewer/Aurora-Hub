<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';

	// How many of each, as bars: a list with its numbers, that is read the same without the bars.
	interface Props {
		title: string;
		/** The level of the title, for screen readers. */
		level?: 3 | 4;
		rows: { name: string; count: number }[];
	}
	let { title, level = 3, rows }: Props = $props();
	const i18n = getI18n();
	const all = $derived(rows.reduce((sum, { count }) => sum + count, 0));
</script>

<div class="chart">
	<svelte:element this={`h${String(level)}`} class="title">{title}</svelte:element>
	<ul>
		{#each rows as { name, count } (name)}
			<li>
				<span class="name">{name}</span>
				<span class="count">{i18n.t.count(count)}</span>
				<span class="track" aria-hidden="true">
					<span style:width="{(count / all) * 100}%"></span>
				</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.chart {
		min-width: 0;
	}

	.title {
		margin: 0 0 12px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 4px 12px;
		font-size: 15px;
		line-height: 22px;
	}

	.name {
		overflow-wrap: anywhere;
	}

	.count {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	/* The whole line is all the reports. */
	.track {
		grid-column: 1 / -1;
		height: 8px;
		border-radius: 4px;
		background: var(--surface-2);
		overflow: hidden;
	}

	.track > span {
		display: block;
		min-width: 4px;
		height: 100%;
		border-radius: 0 4px 4px 0;
		background: var(--violet);
	}

	@media (forced-colors: active) {
		.track {
			border: 1px solid CanvasText;
		}

		.track > span {
			background: Highlight;
			forced-color-adjust: none;
		}
	}
</style>
