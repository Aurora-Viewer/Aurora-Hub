<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { onDestroy, tick } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { archiveAddress, bringAddress, settingsAddress } from '#lib/address.ts';
	import { ARCHIVED_COLUMNS } from '#lib/archive.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import FailedList from '../import/FailedList.svelte';
	import ProgressBar from '../import/ProgressBar.svelte';
	import { Bringer } from './bringer.svelte.ts';

	// Where a founder brings the old task list: a file, and the browser sends it.
	const i18n = getI18n();
	const t = $derived(i18n.t.archive.bring);
	const words = $derived(i18n.t.importing);

	const bringer = new Bringer(bringAddress, () => void refreshAll());
	onDestroy(() => {
		bringer.stop();
	});
	const all = $derived(bringer.entries.length);
	const paused = $derived(bringer.is === 'stopped' || bringer.is === 'silent');
	const working = $derived(bringer.is === 'running' || bringer.is === 'stopping');
	const counts = $derived(
		ARCHIVED_COLUMNS.map((column) => ({
			name: i18n.t.tasks.columns[column],
			count: bringer.entries.filter((one) => one.column === column).length
		})).filter(({ count }) => count > 0)
	);

	const did = $derived([
		...(bringer.added > 0 ? [t.came(bringer.added)] : []),
		...(bringer.changed > 0 ? [t.changed(bringer.changed)] : [])
	]);

	let field = $state<HTMLInputElement>();
	let step = $state<HTMLElement>();
	/** The button that was pressed is gone: the next one is in here. */
	async function look() {
		await tick();
		step?.focus();
	}
	async function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const { currentTarget: input } = event;
		const [file] = input.files ?? [];
		if (!file) return;
		await bringer.choose(file);
		// The same file can be chosen again.
		input.value = '';
		if (bringer.is === 'ready') await look();
	}
	async function go() {
		const over = bringer.go();
		await look();
		await over;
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
	<input bind:this={field} type="file" accept="application/json,.json" hidden onchange={choose} />
	{#if bringer.is === 'waiting'}
		<section>
			{@render chooser(t.choose, false)}
			<p id="choose-hint" class="hint">{t.chooseHint}</p>
			{#if bringer.wrong}
				<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{t.wrong}</p>
			{/if}
		</section>
	{:else}
		<section class="card" bind:this={step} tabindex="-1" aria-labelledby="found-title">
			<h2 id="found-title">{t.found(all)}</h2>
			<dl>
				{#each counts as { name, count } (name)}
					<div>
						<dt>{name}</dt>
						<dd>{i18n.t.count(count)}</dd>
					</div>
				{/each}
			</dl>
			{#if bringer.is === 'ready'}
				<div class="actions">
					{#if all > 0}
						<button type="button" class="button" onclick={() => void go()}>{t.start}</button>
					{/if}
					{@render chooser(t.chooseOther, true)}
				</div>
			{:else if working || paused}
				<ProgressBar
					label={words.bar}
					part={all ? bringer.sent / all : 1}
					text={t.doing(bringer.sent, all)}
				/>
				<p class="result" class:wrong={bringer.is === 'silent'} role="status">
					{#if bringer.again}{words.again}
					{:else if bringer.is === 'stopped'}{words.stopped}
					{:else if bringer.is === 'silent'}
						<IconAlert size={20} aria-hidden="true" />{words.silent}
					{/if}
				</p>
				<div class="actions">
					{#if paused}
						<button type="button" class="button" onclick={() => void go()}>{words.goOn}</button>
						{@render chooser(t.chooseOther, true)}
					{:else}
						<button
							type="button"
							class="button quiet"
							aria-disabled={bringer.is === 'stopping'}
							onclick={() => {
								bringer.stop();
							}}
						>
							{bringer.is === 'stopping' ? words.stopping : words.stop}
						</button>
					{/if}
				</div>
			{:else}
				<div class="result" role="status">
					<p>
						<IconDone size={20} aria-hidden="true" />
						{did.length > 0 ? did.join(' ') : t.nothingNew}
					</p>
				</div>
				<div class="actions">
					<a class="text-link" href={archiveAddress()}>{t.toArchive}</a>
					{@render chooser(t.chooseOther, true)}
				</div>
			{/if}
		</section>
		{#if bringer.failed.length > 0 && !working}<FailedList failed={bringer.failed} />{/if}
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
