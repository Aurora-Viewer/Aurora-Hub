<script lang="ts">
	import IconNone from '@tabler/icons-svelte/icons/device-desktop-x';
	import IconNothing from '@tabler/icons-svelte/icons/zoom-exclamation';
	import { crashesAddress } from '#lib/address.ts';
	import { MOST_ROWS, ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import type { CrashAnswer } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import CrashCharts from './CrashCharts.svelte';
	import CrashDecisions from './CrashDecisions.svelte';
	import CrashLine from './CrashLine.svelte';
	import CrashOpen from './CrashOpen.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.crashes);
	const title = $derived(i18n.t.teamPages.crashes);
	const { all, place, open } = $derived(data);

	// What the last button did, said until another one does something. Without JavaScript, it comes with
	// the page.
	let latest = $state<{ answer: CrashAnswer | undefined }>();
	const answer = $derived<CrashAnswer | undefined>(latest ? latest.answer : (form ?? undefined));
	const figures = $derived([
		{ label: t.figures.reports, count: all.reports },
		{ label: t.figures.groups, count: all.groups },
		{ label: t.figures.fresh, count: all.fresh }
	]);
</script>

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
</svelte:head>

<div class="heading">
	<h1>{title}</h1>
	<p>{t.intro}</p>
</div>

{#if all.groups === 0}
	<EmptyList icon={IconNone} title={t.none} text={t.noneHint} />
{:else}
	<h2 id="all-title" class="read-out">{t.all}</h2>
	<section class="all" aria-labelledby="all-title">
		<dl>
			{#each figures as { label, count } (label)}
				<div>
					<dt>{label}</dt>
					<dd>{i18n.t.count(count)}</dd>
				</div>
			{/each}
		</dl>
		<CrashCharts charts={all.charts} level={3} />
	</section>

	<SearchBox
		search={{ text: place.text, choice: place.version }}
		label={t.search}
		example={t.example}
		hint={t.hint}
		menu={{
			name: 'version',
			label: t.version,
			choices: [
				{ value: '', label: t.everyVersion },
				...data.versions.map((one) => ({ value: one, label: one }))
			]
		}}
		address={(text: string, version: string) => crashesAddress({ text, version })}
	/>

	<h2 class="read-out">{t.groups}</h2>
	{#if data.rows.length > 0}
		<ul>
			{#each data.rows as crash (crash.id)}
				<CrashLine
					{crash}
					{place}
					says={open?.id === crash.id && open.says !== null}
					now={data.now}
					children={open?.id === crash.id ? inside : undefined}
				/>
				{#snippet inside()}
					{#if open}
						<div class="zones">
							<CrashOpen {open} now={data.now} />
							{#key crash.id}
								<CrashDecisions
									{crash}
									undo={open.undo}
									{place}
									answer={answer?.id === crash.id ? answer : undefined}
									ondone={(went: CrashAnswer | undefined) => {
										latest = { answer: went };
									}}
								/>
							{/key}
						</div>
					{/if}
				{/snippet}
			{/each}
		</ul>
		{#if data.more && place.rows < MOST_ROWS}
			<a
				class="button quiet"
				href={crashesAddress({ ...place, rows: place.rows + ROWS_PER_PAGE })}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{i18n.t.board.showMore}
			</a>
		{/if}
	{:else}
		<div class="nothing">
			<EmptyList icon={IconNothing} title={t.notFound} text={t.notFoundHint} />
		</div>
	{/if}
{/if}

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 16px;
		margin-bottom: 24px;
	}

	.heading p {
		color: var(--text-2);
	}

	.all {
		display: grid;
		grid-template-columns: 176px minmax(0, 1fr);
		gap: 32px 40px;
		margin-bottom: 40px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	dl {
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin: 0;
	}

	dt {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	dd {
		margin: 0;
		font-size: 30px;
		line-height: 38px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	ul {
		margin: 16px -16px 0;
	}

	.nothing {
		margin-top: 16px;
	}

	.zones {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 32px 48px;
		align-items: start;
	}

	.button {
		margin-top: 16px;
	}

	@media (max-width: 1000px) {
		.all {
			grid-template-columns: minmax(0, 1fr);
		}

		dl {
			flex-direction: row;
			flex-wrap: wrap;
			gap: 16px 40px;
		}

		.zones {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 700px) {
		.all {
			padding: 16px;
		}

		dl {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			align-items: end;
			gap: 16px;
		}

		ul {
			margin-inline: 0;
		}
	}
</style>
