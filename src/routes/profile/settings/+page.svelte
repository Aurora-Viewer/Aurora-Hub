<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDownload from '@tabler/icons-svelte/icons/download';
	import type { SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { agentsAddress, profileAddress } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import SwitchSetting from '#lib/components/SwitchSetting.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { SettingsAnswer } from '#lib/profile.ts';
	import type { PageProps } from './$types';
	import { leave } from './asking.ts';
	import Devices from './Devices.svelte';
	import GitHubAccount from './GitHubAccount.svelte';
	import PhotoSetting from './PhotoSetting.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile);

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<{ answer: SettingsAnswer | undefined }>();
	const answer = $derived(latest ? latest.answer : (form ?? undefined));

	/** Sends a form where the person is, then brings the page up to date without its question. */
	const send =
		(then?: () => void): SubmitFunction =>
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			latest = {
				answer:
					result.type === 'error' ? { why: 'failed' } : (result.data as SettingsAnswer | undefined)
			};
			if (result.type === 'success') {
				await goto(profileAddress('settings', { all: data.all }), {
					replace: true,
					reset: false,
					refreshAll: true
				});
			}
			then?.();
		};

	const showAdult = $derived(data.person?.showAdult ?? false);
	const failed = $derived(answer && 'why' in answer ? answer.why : undefined);
</script>

<svelte:head>
	<title>{t.settings} · {i18n.t.siteName}</title>
</svelte:head>

{#if failed === 'failed'}
	<p class="result wrong" role="alert">
		<IconAlert size={20} aria-hidden="true" />{i18n.t.teamHalf.failed}
	</p>
{/if}
<div class="columns" class:more={data.github}>
	<section aria-labelledby="pictures-title">
		<h2 id="pictures-title">{t.pictures}</h2>
		{#if !data.blocked || data.person?.photo || answer}
			<PhotoSetting photo={data.person?.photo ?? null} {answer} {send} />
		{/if}
		<SwitchSetting id="adult" {...t.adult} on={showAdult} action="?/adult" send={send()} />
	</section>

	<section aria-labelledby="news-title">
		<h2 id="news-title">{t.news}</h2>
		<SwitchSetting
			id="chat-news"
			{...t.chatNews}
			on={data.chatNews}
			action="?/chatNews"
			send={send()}
		/>
	</section>

	{#if data.github}
		<section aria-labelledby="there-title">
			<h2 id="there-title">{t.github.section}</h2>
			<GitHubAccount github={data.github} {answer} {send} />
		</section>
	{/if}

	<section aria-labelledby="agents-section">
		<h2 id="agents-section">{i18n.t.agents.section}</h2>
		<SettingRow id="agents" {...i18n.t.agents.setting}>
			{#snippet control()}
				<a class="button quiet" href={agentsAddress()} aria-describedby="agents-title">
					{data.agents > 0 ? i18n.t.agents.count(data.agents) : i18n.t.agents.open}
				</a>
			{/snippet}
		</SettingRow>
	</section>

	<div class="side">
		<Devices devices={data.devices} all={data.all} ask={data.ask} now={data.now} {answer} {send} />
	</div>

	<section aria-labelledby="account-title">
		<h2 id="account-title">{t.account}</h2>
		<SettingRow id="data" title={t.data.title} hint={t.data.hint}>
			{#snippet control()}
				<a
					class="button quiet"
					href={resolve('/profile/my-data')}
					aria-describedby="data-title data-hint"
					data-sveltekit-reload
				>
					<IconDownload size={20} aria-hidden="true" />{t.data.download}
				</a>
			{/snippet}
		</SettingRow>
		<SettingRow id="delete" title={t.delete.title} hint={t.delete.hint}>
			{#snippet control()}
				{#if data.ask !== 'delete'}
					<a
						class="button quiet danger"
						id="ask-delete"
						href={profileAddress('settings', { all: data.all, ask: 'delete' })}
						aria-describedby="delete-title delete-hint"
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						{t.delete.start}
					</a>
				{/if}
			{/snippet}
			{#if data.ask === 'delete'}
				<Asking
					question={t.delete.ask}
					yes={t.delete.yes}
					action="?/delete"
					cancel={profileAddress('settings', { all: data.all })}
					oncancel={() => void leave('delete', data.all)}
					send={send()}
				/>
			{/if}
			{#if failed === 'only-founder'}
				<p class="result wrong" role="alert">
					<IconAlert size={20} aria-hidden="true" />{t.delete.onlyFounder}
				</p>
			{/if}
		</SettingRow>
	</section>
</div>

<style>
	.columns {
		display: flex;
		flex-direction: column;
		gap: 48px;
	}

	.button.danger {
		color: var(--danger);
	}

	@media (min-width: 1000px) {
		.columns {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-template-rows: auto auto auto 1fr;
			gap: 48px 64px;
			align-items: start;
		}

		.side {
			grid-area: 1 / 2 / 5;
		}

		.more {
			grid-template-rows: auto auto auto auto 1fr;
		}

		.more .side {
			grid-row-end: 6;
		}
	}
</style>
