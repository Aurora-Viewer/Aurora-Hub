<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { bringPageAddress, importAddress } from '#lib/address.ts';
	import ChoiceMenu from '#lib/components/ChoiceMenu.svelte';
	import Online from '#lib/components/Online.svelte';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import SwitchSetting from '#lib/components/SwitchSetting.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { POST_SETTINGS, SETTINGS, type HubAnswer, type SettingName } from '#lib/settings.ts';
	import type { PageProps } from './$types';
	import AiSetting from './AiSetting.svelte';
	import FreezeSetting from './FreezeSetting.svelte';
	import GitHubSetting from './GitHubSetting.svelte';
	import ImportedSetting from './ImportedSetting.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings);

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<HubAnswer>();
	const answer = $derived<HubAnswer | undefined>(latest ?? form ?? undefined);
	const saved = $derived(answer && 'saved' in answer ? answer : undefined);
	const freeze = $derived(answer && 'freeze' in answer ? answer : undefined);
	const test = $derived(answer && 'test' in answer ? answer.test : undefined);
	const asking = $derived(answer && 'ask' in answer ? answer.ask : undefined);
	const ai = $derived(answer && 'ai' in answer ? answer.ai : undefined);
	const compare = $derived(answer && 'compare' in answer ? answer.compare : undefined);
	const came = $derived(answer ? ('github' in answer ? answer.github : undefined) : data.came);
	let busy = $state(false);

	const send: SubmitFunction =
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const said: HubAnswer =
				result.type === 'error' ? { why: 'failed' } : (result.data as HubAnswer);
			latest = said;
			await refreshAll();
			if (submitter && 'saved' in said) {
				// "Undo" is gone.
				await tick();
				document.getElementById(said.saved.name)?.focus();
			} else if (submitter && 'freeze' in said) {
				await tick();
				document.getElementById('freeze')?.focus();
			} else if (submitter && 'compare' in said) {
				// What starts it and what stops it take turns.
				await tick();
				document.getElementById('compare')?.focus();
			}
		};

	/** "Cancel": the button that asked is back. */
	async function keep(button: string) {
		latest = undefined;
		await tick();
		document.getElementById(button)?.focus();
	}

	const sendTest: SubmitFunction = (input) => {
		if (busy) return input.cancel();
		busy = true;
		const done = send(input);
		return async (answered) => {
			await (
				await done
			)?.(answered);
			busy = false;
		};
	};
</script>

<svelte:head>
	<title>{i18n.t.teamPages.settings} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet value(name: SettingName)}
	{@const { title, hint, choice } = t.values[name]}
	{@const here = saved?.saved.name === name ? saved : undefined}
	<SettingRow id={name} {title} {hint}>
		{#snippet control()}
			<div class="menu">
				<ChoiceMenu
					id={name}
					name="value"
					value={String(data.values[name])}
					choices={SETTINGS[name].choices.map((one) => ({
						value: String(one),
						label: choice(one)
					}))}
					labelledby="{name}-title"
					describedby="{name}-hint"
					save={t.save}
					action="?/set"
					{send}
				>
					<input type="hidden" name="name" value={name} />
				</ChoiceMenu>
			</div>
		{/snippet}
		<div class="result" role="status">
			{#if here}
				<p>
					<IconDone size={20} aria-hidden="true" />{here.undone ? t.undone : t.saved}
				</p>
				{#if !here.undone && here.saved.before !== here.saved.after}
					<form method="POST" action="?/set" use:enhance={send}>
						<input type="hidden" name="name" value={name} />
						<input type="hidden" name="value" value={here.saved.before} />
						<input type="hidden" name="undo" value="yes" />
						<button class="text-link">{t.undo}</button>
					</form>
				{/if}
			{/if}
		</div>
	</SettingRow>
{/snippet}

<p class="intro">{t.intro}</p>
{#if answer && 'why' in answer}
	<p class="result wrong" role="alert">
		<IconAlert size={20} aria-hidden="true" />{i18n.t.teamHalf.failed}
	</p>
{/if}

<div class="columns">
	<section aria-labelledby="posts-title">
		<h2 id="posts-title">{t.posts}</h2>
		<SwitchSetting
			id="read-only"
			title={t.values['read-only'].title}
			hint={t.values['read-only'].hint}
			on={data.values['read-only'] === 1}
			action="?/readOnly"
			{send}
		/>
		{#each POST_SETTINGS as name (name)}{@render value(name)}{/each}
		<FreezeSetting
			{...data.freeze}
			kinds={data.kinds}
			saved={freeze?.freeze}
			undone={!!freeze?.undone}
			{send}
		/>
		<SettingRow id="import" title={i18n.t.importing.row} hint={i18n.t.importing.rowHint}>
			{#snippet control()}
				<a class="text-link" href={importAddress()}>{i18n.t.importing.open}</a>
			{/snippet}
		</SettingRow>
		<SettingRow
			id="old-tasks"
			title={i18n.t.archive.bring.title}
			hint={i18n.t.archive.bring.rowHint}
		>
			{#snippet control()}
				<a class="text-link" href={bringPageAddress()}>{i18n.t.archive.bring.open}</a>
			{/snippet}
		</SettingRow>
	</section>

	<section aria-labelledby="around-title">
		<h2 id="around-title">{t.around}</h2>
		<SettingRow id="object" title={t.object.title} hint={t.object.hint}>
			{#snippet control()}
				<form method="POST" action="?/test" use:enhance={sendTest}>
					<button class="button quiet" aria-disabled={busy} aria-describedby="object-title">
						{t.object.test}
					</button>
				</form>
			{/snippet}
			<Online
				here={data.object.here}
				text={data.object.here ? t.object.here : t.object.away}
				last={!data.object.here && data.object.last
					? t.object.last(i18n.t.ago(data.object.last, data.now))
					: undefined}
			/>
			<div class="result" role="status">
				{#if test === 'sent'}
					<p><IconDone size={20} aria-hidden="true" />{t.object.sent}</p>
				{/if}
			</div>
			{#if test === 'silent'}
				<p class="result wrong" role="alert">
					<IconAlert size={20} aria-hidden="true" />{t.object.silent}
				</p>
			{/if}
		</SettingRow>
		<GitHubSetting
			github={data.github}
			now={data.now}
			{came}
			asking={asking === 'github'}
			{send}
			oncancel={() => void keep('ask-disconnect')}
		/>
		<AiSetting
			ai={data.ai}
			most={data.values['ai-dollars']}
			typed={data.aiKey}
			came={ai}
			asking={asking === 'ai'}
			{send}
			oncancel={() => void keep('ask-disconnect-ai')}
		/>
		{#if data.ai.is === 'connected'}
			{@render value('ai-dollars')}
			{#if data.imported}
				<ImportedSetting
					looks={data.imported}
					ai={data.ai}
					most={data.values['ai-dollars']}
					came={compare}
					asking={asking === 'compare'}
					{send}
					oncancel={() => void keep('compare')}
				/>
			{/if}
		{/if}
		{#if data.backups}
			{@const backups = data.backups}
			<SettingRow id="backups" title={t.backups.title} hint={t.backups.hint}>
				{#snippet control()}
					<Online
						here={backups.is === 'safe'}
						text={t.backups.is[backups.is]}
						last={backups.is === 'none'
							? undefined
							: t.backups.last(i18n.t.ago(backups.last, data.now))}
					/>
				{/snippet}
			</SettingRow>
		{/if}
	</section>

	<section aria-labelledby="crashes-title">
		<h2 id="crashes-title">{i18n.t.teamPages.crashes}</h2>
		{@render value('crash-months')}
	</section>
</div>

<style>
	.intro {
		color: var(--text-2);
	}

	.columns {
		display: grid;
		/* A long field does not make the page wider. */
		grid-template-columns: minmax(0, 1fr);
		gap: 48px 64px;
		align-items: start;
		margin-top: 32px;
	}

	.menu {
		width: 220px;
	}

	@media (min-width: 1000px) {
		.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 700px) {
		.menu {
			width: 260px;
		}
	}
</style>
