<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconOpen from '@tabler/icons-svelte/icons/tools';
	import { onDestroy, tick } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { blogAddress, maintenanceAddress, sendAddresses, settingsAddress } from '#lib/address.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import FailedList from './FailedList.svelte';
	import { countHere } from './folder.ts';
	import { Importer } from './importer.svelte.ts';
	import ProgressBar from './ProgressBar.svelte';
	import TakeBack from './TakeBack.svelte';

	// Where a founder brings what the boards before the hub had: a folder, and the browser sends it.
	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.importing);

	const importer = new Importer(sendAddresses, () => void refreshAll());
	onDestroy(() => {
		importer.stop();
	});

	const folder = $derived(importer.folder);
	const working = $derived(importer.is === 'running' || importer.is === 'stopping');
	const paused = $derived(importer.is === 'stopped' || importer.is === 'silent');
	const here = $derived(folder ? countHere(folder.posts, data.here) : 0);
	const kinds = $derived(Object.groupBy(folder?.posts ?? [], (one) => one.kind));
	const counts = $derived(
		folder
			? [
					{ name: t.ideas, count: kinds.idea?.length ?? 0 },
					{ name: t.problems, count: kinds.problem?.length ?? 0 },
					{ name: t.comments, count: folder.comments },
					{ name: t.pictures, count: folder.pictures },
					...(folder.articles.length ? [{ name: t.articles, count: folder.articles.length }] : [])
				]
			: []
	);
	const noLink = $derived(
		folder?.posts.some((one) => one.source === 'github') && folder.project !== data.project
			? folder.project
			: undefined
	);
	const did = $derived([
		...(importer.added ? [t.added(importer.added)] : []),
		...(importer.changed ? [t.changed(importer.changed)] : []),
		...(importer.addedArticles ? [t.addedArticles(importer.addedArticles)] : []),
		...(importer.addedPictures ? [t.addedPictures(importer.addedPictures)] : [])
	]);

	let removing = $state(false);
	let removed = $state(false);
	let field = $state<HTMLInputElement>();
	let step = $state<HTMLElement>();

	function onremoved() {
		removed = true;
		importer.restart();
	}

	/** The button that was pressed is gone: the next one is in here. */
	async function look() {
		await tick();
		step?.focus();
	}

	async function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const { currentTarget: input } = event;
		const files = [...(input.files ?? [])];
		// The same folder can be chosen again.
		input.value = '';
		await importer.choose(files);
		if (importer.is === 'ready') await look();
	}

	async function go() {
		removed = false;
		const over = importer.go();
		await look();
		await over;
		await refreshAll();
		await look();
	}
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet chooser(name: string, quiet: boolean)}
	<button
		type="button"
		class={quiet ? 'text-link' : 'button'}
		aria-describedby={quiet ? undefined : 'choose-hint'}
		onclick={() => field?.click()}
	>
		{name}
	</button>
{/snippet}

<a class="text-link back" href={settingsAddress('general')}>
	<IconBack size={20} aria-hidden="true" />{i18n.t.teamPages.settings}
</a>
<h1>{t.title}</h1>
<p class="intro">{t.intro}</p>

<noscript><p class="no-script">{t.noScript}</p></noscript>

<div class="steps">
	{#if !data.closed}
		<EmptyList icon={IconOpen} title={t.hubOpen} text={t.hubOpenText}>
			<a class="button quiet" href={maintenanceAddress()}>{t.toSwitch}</a>
		</EmptyList>
	{:else}
		<input bind:this={field} type="file" webkitdirectory multiple hidden onchange={choose} />
		{#if !folder}
			<section>
				{#if importer.is === 'reading'}
					<p class="reading" role="status">{t.reading}</p>
				{:else}
					{@render chooser(t.choose, false)}
					<p id="choose-hint" class="hint">{t.chooseHint}</p>
				{/if}
				{#if importer.wrong}
					<p class="result wrong" role="alert">
						<IconAlert size={20} aria-hidden="true" />{t.wrong[importer.wrong]}
					</p>
				{/if}
			</section>
		{:else}
			<section class="card" bind:this={step} tabindex="-1" aria-labelledby="found-title">
				<h2 id="found-title">{t.found}</h2>
				<dl>
					{#each counts as { name, count } (name)}
						<div>
							<dt>{name}</dt>
							<dd>{i18n.t.count(count)}</dd>
						</div>
					{/each}
				</dl>

				{#if importer.is === 'ready'}
					{#if here > 0}<p>{t.here(here, here === folder.posts.length)}</p>{/if}
					{#if noLink}<p>{t.noLink(noLink)}</p>{/if}
					<div class="actions">
						<button type="button" class="button" onclick={() => void go()}>{t.start}</button>
						{@render chooser(t.chooseOther, true)}
					</div>
				{:else if working || paused}
					<ProgressBar
						label={t.bar}
						part={importer.part}
						text={t.doing[importer.doing](
							importer[importer.doing],
							importer.doing === 'posts' ? folder.posts.length : folder.pictures
						)}
					/>
					<p class="result" class:wrong={importer.is === 'silent'} role="status">
						{#if importer.again}{t.again}
						{:else if importer.is === 'stopped'}{t.stopped}
						{:else if importer.is === 'silent'}
							<IconAlert size={20} aria-hidden="true" />{t.silent}
						{/if}
					</p>
					<div class="actions">
						{#if paused}
							<button type="button" class="button" onclick={() => void go()}>{t.goOn}</button>
							{@render chooser(t.chooseOther, true)}
						{:else}
							<button
								type="button"
								class="button quiet"
								aria-disabled={importer.is === 'stopping'}
								onclick={() => {
									importer.stop();
								}}
							>
								{importer.is === 'stopping' ? t.stopping : t.stop}
							</button>
						{/if}
					</div>
					<p class="hint">{t.canLeave}</p>
				{:else}
					<div class="result" role="status">
						<p><IconDone size={20} aria-hidden="true" />{t.done}</p>
					</div>
					{#if did.length > 0}
						<ul>
							{#each did as line (line)}<li>{line}</li>{/each}
						</ul>
					{:else if importer.failed.length === 0}
						<p>{t.nothingNew}</p>
					{/if}
					<div class="actions">
						{#if folder.articles.length > 0}
							<a class="text-link" href={blogAddress()}>{t.toBlog}</a>
						{/if}
						{@render chooser(t.chooseOther, true)}
					</div>
				{/if}
			</section>
			{#if importer.failed.length > 0 && !working}<FailedList failed={importer.failed} />{/if}
		{/if}
		<!-- Once all of it is gone, it still says so. -->
		{#if removing || removed || (!working && data.brought.left + data.brought.stay > 0)}
			<TakeBack
				address={sendAddresses.posts}
				brought={data.brought}
				bind:busy={removing}
				{onremoved}
			/>
		{/if}
	{/if}
</div>

<style>
	.back {
		margin-top: -16px;
	}

	.intro {
		max-width: 720px;
		margin-top: 8px;
		color: var(--text-2);
	}

	.no-script {
		margin-top: 24px;
		font-weight: 600;
	}

	.steps {
		max-width: 720px;
		margin-top: 32px;
	}

	@media (scripting: none) {
		.steps {
			display: none;
		}
	}

	.reading {
		min-height: 52px;
		display: flex;
		align-items: center;
	}

	.hint {
		margin-top: 12px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.wrong {
		margin-top: 12px;
	}

	.card {
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.card:focus {
		outline: none;
	}

	.card > p {
		margin-top: 16px;
		overflow-wrap: anywhere;
	}

	.card > .hint {
		margin-top: 12px;
	}

	h2 {
		font-size: 19px;
		line-height: 28px;
	}

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 40px;
		margin: 12px 0 24px;
	}

	dt {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	dd {
		margin: 0;
		font-size: 22px;
		line-height: 30px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	ul {
		color: var(--text-2);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
		margin-top: 16px;
	}

	@media (max-width: 700px) {
		.card {
			padding: 16px;
		}

		dl {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
