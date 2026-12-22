<script lang="ts">
	import IconRejected from '@tabler/icons-svelte/icons/eye-off';
	import IconHeld from '@tabler/icons-svelte/icons/hourglass';
	import { moderationAddress } from '#lib/address.ts';
	import type { Hidden } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// Why nobody else sees this post, for its author and for the moderators.
	interface Props {
		why: Exclude<Hidden, 'merged'>;
		mine: boolean;
		moderates: boolean;
	}
	let { why, mine, moderates }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
	const Icon = $derived(why === 'held' ? IconHeld : IconRejected);
</script>

<section aria-labelledby="not-shown">
	<h2 id="not-shown"><Icon size={22} aria-hidden="true" />{t[why].title}</h2>
	<p>{mine ? t[why].mine : t[why].theirs}</p>
	{#if why === 'held' && moderates}
		<a class="text-link" href={moderationAddress()}>{t.held.open}</a>
	{/if}
</section>

<style>
	section {
		grid-column: 1 / -1;
		margin-top: 12px;
		padding-top: 20px;
		border-top: 1px solid var(--divider);
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 19px;
		line-height: 28px;
	}

	h2 > :global(svg) {
		color: var(--amber);
	}

	p {
		max-width: 720px;
		margin-top: 4px;
		color: var(--text-2);
	}
</style>
