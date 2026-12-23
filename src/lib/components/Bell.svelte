<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import IconBell from '@tabler/icons-svelte/icons/bell';
	import { profileAddress } from '#lib/address.ts';
	import { BELL, type BellLine } from '#lib/bell.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { tellRead } from '#lib/read.ts';
	import NewsLine from './NewsLine.svelte';
	import Popup from './Popup.svelte';

	// What happened to the posts someone follows, to their private requests, to their pull requests, to
	// the tasks they have, to the tests that ask for them and on the wall of the team: one line for each
	// (docs/SPEC.md, section 10).
	let { rows, at }: { rows: BellLine[]; at: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.bell);

	const fresh = $derived(rows.filter((row) => row.unread));
	const groups = $derived(
		[
			{ title: t.fresh, rows: fresh },
			{ title: t.earlier, rows: rows.filter((row) => !row.unread) }
		].filter((group) => group.rows.length > 0)
	);

	/** Everything was read a moment ago, and since when before that. */
	let undo = $state<{ before: Date | null }>();
	async function readAll() {
		undo = await tellRead({ at });
	}
	async function takeBack() {
		if (undo) await tellRead({ at: undo.before });
		undo = undefined;
	}

	// Something may have happened while they were elsewhere. What came is shown: NewsPopup.svelte.
	const EVERY = 10_000;
	/** A page that asks while the hub restarts would load again, and lose what they were writing. */
	const isUp = () =>
		fetch(resolve('/health')).then(
			({ ok }) => ok,
			() => false
		);
	onMount(() => {
		const look = async () => {
			if (document.visibilityState === 'visible' && (await isUp())) await invalidate(BELL);
		};
		const timer = setInterval(() => void look(), EVERY);
		const comeBack = () => void look();
		document.addEventListener('visibilitychange', comeBack);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', comeBack);
		};
	});
</script>

<Popup id="bell" label={t.button(fresh.length)} width={400} sheet>
	{#snippet face()}
		<IconBell size={22} aria-hidden="true" />
		{#if fresh.length > 0}
			<span class="count" aria-hidden="true">{fresh.length > 9 ? '9+' : fresh.length}</span>
		{/if}
	{/snippet}

	<div class="top">
		<h2>{t.title}</h2>
		<div class="read">
			<p role="status">{undo && fresh.length === 0 ? t.allRead : ''}</p>
			{#if fresh.length > 0}
				<button class="text-link" type="button" onclick={readAll}>{t.readAll}</button>
			{:else if undo}
				<button class="text-link" type="button" onclick={takeBack}>{t.undo}</button>
			{/if}
		</div>
	</div>
	{#each groups as group (group.title)}
		<h3>{group.title}</h3>
		<ul>
			{#each group.rows as row (`${row.kind} ${String(row.id)}`)}
				<li><NewsLine {row} {at} /></li>
			{/each}
		</ul>
	{:else}
		<p class="none"><strong>{t.none}</strong> {t.noneHint}</p>
	{/each}
	{#if rows.length > 0}
		<a class="text-link all" href={profileAddress('following')}>{t.all}</a>
	{/if}
</Popup>

<style>
	.count {
		position: absolute;
		top: 2px;
		right: 0;
		min-width: 22px;
		padding-inline: 5px;
		border: 2px solid var(--bg);
		border-radius: 999px;
		background: var(--unread);
		color: var(--on-primary);
		font-size: 14px;
		line-height: 18px;
		font-weight: 700;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.all {
		margin-left: 12px;
		font-size: 16px;
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 16px;
		padding-inline: 12px;
	}

	h2 {
		font-size: 17px;
		line-height: 44px;
	}

	.read {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--text-2);
		font-size: 15px;
	}

	.read .text-link {
		font-size: 15px;
	}

	h3 {
		padding: 12px 12px 4px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.none {
		padding: 8px 12px 16px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		white-space: normal;
	}

	.none strong {
		color: var(--text);
		font-weight: 600;
	}
</style>
