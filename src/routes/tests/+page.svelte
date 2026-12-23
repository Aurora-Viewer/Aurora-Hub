<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconTests from '@tabler/icons-svelte/icons/test-pipe';
	import { enhance } from '$app/forms';
	import { newTestAddress, testsAddress } from '#lib/address.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { TestRow } from '#lib/tests.ts';
	import type { PageProps } from './$types';
	import TestLine from './TestLine.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);
	const title = $derived(data.closed ? t.closedTitle : data.all ? i18n.t.teamPages.tests : t.tab);
	const nothing = $derived(data.forThem.length + data.others.length === 0);
	const said = $derived.by(() => {
		if (form?.back) return t.back(form.back.title);
		return data.removed && t.removed(data.removed.title);
	});
</script>

{#snippet list(rows: TestRow[], waits: boolean)}
	<ul>
		{#each rows as test (test.id)}
			<li><TestLine {test} {waits} level={data.closed ? 'h2' : 'h3'} now={data.now} /></li>
		{/each}
	</ul>
{/snippet}

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
</svelte:head>

{#if data.closed}
	<a class="text-link back" href={testsAddress()}>
		<IconBack size={20} aria-hidden="true" />{t.open}
	</a>
{/if}
<div class="head">
	<h1>{title}</h1>
	{#if data.mayAdd && !data.closed}
		<a class="button" href={newTestAddress()}>
			<IconPlus size={20} aria-hidden="true" />{t.add}
		</a>
	{/if}
</div>

<div class="result" role="status">
	{#if said}
		<p><IconDone size={20} aria-hidden="true" />{said}</p>
		{#if !form?.back && data.removed}
			<form method="POST" action="?/putBack" use:enhance>
				<input type="hidden" name="test" value={data.removed.id} />
				<button class="text-link">{i18n.t.teamHalf.undo}</button>
			</form>
		{/if}
	{/if}
</div>
{#if form?.why}
	<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{t.tooLate}</p>
{/if}

{#if nothing}
	<div class="none">
		{#if data.mayAdd && data.over === 0}
			<EmptyList icon={IconTests} title={t.none} text={t.noneHint} />
		{:else}
			<EmptyList icon={IconTests} title={t.nothing} text={t.nothingHint} />
		{/if}
	</div>
{:else if data.closed}
	{@render list(data.others, false)}
{:else}
	{#if data.forThem.length > 0}
		<section aria-labelledby="for-you">
			<h2 id="for-you">{t.forYou}</h2>
			{@render list(data.forThem, true)}
		</section>
	{/if}
	{#if data.others.length > 0}
		<section aria-labelledby="others">
			<h2 id="others">{data.all ? (data.forThem.length > 0 ? t.others : t.open) : t.answered}</h2>
			{@render list(data.others, false)}
		</section>
	{/if}
{/if}
{#if !data.closed && data.over > 0}
	<a class="text-link over" href={testsAddress({ closed: true })}>{t.closed(data.over)}</a>
{/if}

<style>
	.back {
		margin-left: -2px;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 8px;
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}

	.none {
		margin-top: 24px;
	}

	section {
		margin-top: 32px;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		margin: 8px -16px 0;
	}

	li {
		position: relative;
	}

	li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.over {
		margin-top: 24px;
	}
</style>
