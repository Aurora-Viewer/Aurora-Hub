<script lang="ts">
	import { callEntry } from '#lib/archive.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Failed } from './folder.ts';

	// What did not come, by its board and its number there, and why.
	interface Props {
		failed: Failed[];
	}
	let { failed }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.importing);

	function name({ source, number, slug, picture }: Failed): string {
		let which = t.noName;
		if (slug) which = t.article(slug);
		else if (source && number) which = `${t.sources[source]} #${String(number)}`;
		// Only the old task list has numbers of no board.
		else if (number) which = callEntry(number);
		return picture ? t.pictureOf(which) : which;
	}
</script>

<section aria-labelledby="failed-title">
	<h2 id="failed-title">{t.failed(failed.length)}</h2>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ul tabindex="0" aria-labelledby="failed-title">
		{#each failed as one, turn (turn)}
			<li><strong>{name(one)}</strong> <span>{t.why[one.why]}</span></li>
		{/each}
	</ul>
</section>

<style>
	section {
		margin-top: 32px;
	}

	h2 {
		margin-bottom: 8px;
		font-size: 19px;
		line-height: 28px;
	}

	/* A long one moves in itself, for the keyboard too. */
	ul {
		max-height: 400px;
		overflow-y: auto;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 16px;
		padding-block: 10px;
		overflow-wrap: anywhere;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	strong {
		font-weight: 600;
	}

	span {
		color: var(--text-2);
	}
</style>
