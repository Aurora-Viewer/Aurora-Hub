<script lang="ts">
	import IconNothing from '@tabler/icons-svelte/icons/checkbox';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, refreshAll } from '$app/navigation';
	import { archiveAddress, entryAddress } from '#lib/address.ts';
	import { callEntry, readArchiveOnly, type ArchiveAnswer } from '#lib/archive.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import DidLine from '../DidLine.svelte';
	import FindLine from '../FindLine.svelte';
	import TeamTabs from '../TeamTabs.svelte';
	import EntryLine from './EntryLine.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.archive);
	const search = $derived(data.search);
	const address = (text: string, only: string) => archiveAddress({ text, only });
	const asked = $derived(search.text !== '' || search.only !== '');

	/** With what is chosen, also once the last one of it is done: the menu has to say what it shows. */
	const withChosen = <One extends string>(all: One[], chosen: One | false | undefined) =>
		chosen && !all.includes(chosen) ? [...all, chosen] : all;
	const menu = $derived.by(() => {
		const only = readArchiveOnly(search.only);
		return {
			columns: withChosen(data.menu.columns, only && 'column' in only && only.column),
			epics: withChosen(data.menu.epics, only && 'epic' in only && only.epic),
			labels: withChosen(data.menu.labels, only && 'label' in only && only.label)
		};
	});

	// What the last button did, said until another page is asked for.
	let latest = $state<ArchiveAnswer>();
	afterNavigate(({ type }) => {
		if (type !== 'enter') latest = undefined;
	});
	const answer = $derived<ArchiveAnswer | undefined>(latest ?? form ?? undefined);
	const did = $derived(answer && 'did' in answer ? answer : undefined);
	const why = $derived.by(() => {
		if (!answer || !('why' in answer)) return undefined;
		return answer.why === 'already' ? t.already : i18n.t.teamHalf[answer.why];
	});
	// The one that just left is said at the bottom, with its own Undo.
	const lately = $derived(
		data.lately.filter((one) => !(did?.did === 'out' && did.number === one.number))
	);

	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const came =
				result.type === 'error' ? { why: 'failed' as const } : (result.data as ArchiveAnswer);
			await refreshAll();
			latest = came;
			// Its line went away with the button that was pressed.
			await tick();
			if ('did' in came && came.did === 'out')
				document.querySelector<HTMLElement>('.did .undo')?.focus();
			else if ('did' in came)
				document.querySelector<HTMLElement>(`#entry-${String(came.number)} a`)?.focus();
		};
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet undo(number: number)}
	<form method="POST" action="?/putBack" use:enhance={send}>
		<input type="hidden" name="entry" value={number} />
		<button class="text-link undo">
			{i18n.t.teamHalf.undo} <span class="read-out">{callEntry(number)}</span>
		</button>
	</form>
{/snippet}

<TeamTabs here="archive" />

<div class="controls">
	<FindLine {search} label={t.search} example={t.example} menu={i18n.t.tasks.only} {address}>
		<option value="">{t.all}</option>
		<optgroup label={i18n.t.tasks.column}>
			{#each menu.columns as column (column)}
				<option value="column:{column}">{i18n.t.tasks.columns[column]}</option>
			{/each}
		</optgroup>
		{#if menu.epics.length > 0}
			<optgroup label={i18n.t.tasks.epic}>
				{#each menu.epics as epic (epic)}<option value="epic:{epic}">{epic}</option>{/each}
			</optgroup>
		{/if}
		{#if menu.labels.length > 0}
			<optgroup label={i18n.t.labels.title}>
				{#each menu.labels as label (label)}
					<option value="label:{label}">{label}</option>
				{/each}
			</optgroup>
		{/if}
	</FindLine>
	<p class="count">{asked ? t.found(data.found) : t.left(data.left)}</p>
</div>

{#if lately.length > 0}
	<section class="lately" aria-labelledby="lately-title">
		<h2 id="lately-title">{t.lately}</h2>
		<ul>
			{#each lately as { number, title, at, via } (number)}
				<li>
					<div>
						<p><a href={entryAddress(number)}>{title}</a></p>
						<MetaLine>
							<span>{callEntry(number)}</span>
							{#if via}<span>{i18n.t.agents.via(via)}</span>{/if}
							<time datetime={at.toISOString()}>{i18n.t.ago(at, data.now)}</time>
						</MetaLine>
					</div>
					{@render undo(number)}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.rows.length > 0}
	<h2 class="read-out">{t.title}</h2>
	<ul class="entries">
		{#each data.rows as entry (entry.number)}
			<li><EntryLine {entry} {send} /></li>
		{/each}
	</ul>
	{#if data.more}
		<a
			class="button quiet more"
			href={archiveAddress({ ...search, rows: search.rows + ROWS_PER_PAGE })}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{i18n.t.board.showMore}
		</a>
	{/if}
{:else}
	<div class="none">
		{#if asked}
			<EmptyList icon={IconNothing} title={i18n.t.tasks.none} text={i18n.t.tasks.noneHint}>
				<a class="button quiet" href={archiveAddress()}>{i18n.t.tasks.showAll}</a>
			</EmptyList>
		{:else}
			<EmptyList icon={IconNothing} title={t.empty} text={t.emptyHint} />
		{/if}
	</div>
{/if}

<DidLine said={did && t.did[did.did](callEntry(did.number))} {why}>
	{#if did?.did === 'out'}{@render undo(did.number)}{/if}
</DidLine>

<style>
	.controls {
		--find-width: 1 1 480px;
		--find-columns: minmax(0, 1fr) minmax(0, 260px);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 24px;
	}

	.count {
		min-width: 80px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.lately {
		margin-top: 32px;
	}

	h2 {
		font-size: 17px;
		line-height: 24px;
	}

	.lately li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		padding-block: 8px;
	}

	.lately li > div {
		min-width: 0;
	}

	.lately p {
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.lately a {
		color: var(--text-2);
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	.entries {
		margin: 24px -16px 0;
	}

	.entries li {
		position: relative;
	}

	.entries li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.more,
	.none {
		margin-top: 24px;
	}

	@media (max-width: 700px) {
		.controls {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 12px;
		}
	}
</style>
