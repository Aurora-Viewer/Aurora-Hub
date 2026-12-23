<script lang="ts">
	import Bars from '#lib/components/Bars.svelte';
	import { COUNTED, type Charts } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// By version, by graphics card and by system: for all the crashes, or for one.
	let { charts, level }: { charts: Charts; level: 3 | 4 } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.crashes);
	/** A name, or one of the words that stand for the ones without a name. */
	const say = (name: string) => (name in t.names ? t.names[name as keyof typeof t.names] : name);
</script>

<div class="charts">
	{#each COUNTED as what (what)}
		<Bars
			title={t.charts[what]}
			{level}
			rows={charts[what].map(({ name, reports }) => ({ name: say(name), count: reports }))}
		/>
	{/each}
</div>

<style>
	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 32px 40px;
	}
</style>
