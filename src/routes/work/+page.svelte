<script lang="ts">
	import IconNothing from '@tabler/icons-svelte/icons/list-check';
	import { tick } from 'svelte';
	import type { SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { workAddress } from '#lib/address.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import SwitchSetting from '#lib/components/SwitchSetting.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { WorkAnswer, WorkRow } from '#lib/work.ts';
	import type { PageProps } from './$types';
	import WorkLine from './WorkLine.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.work);

	// A post that is given to someone stays where it is until the page is opened again: whoever gives
	// work is in the middle of a list.
	const read = $derived({ ...data.work, workers: data.workers });
	const came = $derived<WorkAnswer | undefined>(form ?? undefined);
	let shown = $derived({ ...read, answer: came });
	const about = $derived.by(() => {
		const { answer } = shown;
		return answer && ('row' in answer ? answer.row.id : answer.post);
	});

	/** What took the place of the button that was pressed. */
	async function focusRow(id: number) {
		await tick();
		const row = document.getElementById(`work-${String(id)}`);
		const found = ['.undo', 'select, button', 'a'].map((what) =>
			row?.querySelector<HTMLElement>(what)
		);
		found.find((one) => one)?.focus();
	}

	const send: SubmitFunction =
		({ submitter, formData }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const post = Number(formData.get('post'));
			const answer =
				result.type === 'error' ? { why: 'failed' as const, post } : (result.data as WorkAnswer);
			if ('row' in answer) {
				const { row, workers = shown.workers } = answer;
				const put = (rows: WorkRow[]) => rows.map((one) => (one.id === row.id ? row : one));
				const { mine, team, free } = shown;
				shown = {
					mine: mine && put(mine),
					team: put(team),
					free: free && { ...free, rows: put(free.rows) },
					workers,
					answer
				};
			} else {
				// What the page showed is old.
				await refreshAll();
				shown = { ...read, answer };
			}
			// A menu that was used is still there.
			if (submitter) await focusRow(post);
		};

	const flip: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'success') await refreshAll();
			else await update();
		};
</script>

<svelte:head>
	<title>{i18n.t.teamPages.work} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet list(rows: WorkRow[])}
	<ul>
		{#each rows as row (row.id)}
			<li class:important={row.highlight}>
				<WorkLine
					{row}
					me={data.me}
					workers={shown.workers}
					mayTake={data.mayTake}
					answer={row.id === about ? shown.answer : undefined}
					{send}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

<h1>{i18n.t.teamPages.work}</h1>

{#if shown.mine}
	<section aria-labelledby="mine-title">
		<h2 id="mine-title">{t.mine}</h2>
		{#if shown.mine.length > 0}
			{@render list(shown.mine)}
		{:else if shown.workers}
			<p class="hint">{t.mineNone}</p>
		{:else}
			<EmptyList icon={IconNothing} title={t.mineNone} text={t.mineNoneHint} />
		{/if}
	</section>
{/if}

<section aria-labelledby="team-title">
	<h2 id="team-title">{t.team}</h2>
	{#if shown.team.length > 0}
		{@render list(shown.team)}
	{:else}
		<p class="hint">{t.teamNone}</p>
	{/if}
</section>

{#if shown.free}
	<section aria-labelledby="free-title">
		<h2 id="free-title">{t.free}</h2>
		<p class="hint">{shown.free.rows.length > 0 ? t.freeHint : t.freeNone}</p>
		{#if data.taking !== undefined}
			<SwitchSetting
				id="taking"
				title={t.taking.title}
				hint={t.taking.hint}
				on={data.taking}
				action="?/taking"
				send={flip}
			/>
		{/if}
		{@render list(shown.free.rows)}
		{#if data.more}
			<a
				class="button quiet"
				href={workAddress(data.rows + ROWS_PER_PAGE)}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{i18n.t.board.showMore}
			</a>
		{/if}
	</section>
{/if}

<style>
	section {
		margin-top: 40px;
	}

	.hint {
		color: var(--text-2);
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

	/* A frame is enough. */
	.important + li::before {
		display: none;
	}

	.important + .important {
		margin-top: 8px;
	}

	section > :global(.empty) {
		margin-top: 16px;
	}

	.button {
		margin-top: 24px;
	}
</style>
