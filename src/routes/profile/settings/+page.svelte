<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDownload from '@tabler/icons-svelte/icons/download';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { profileAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { SettingsAnswer } from '#lib/profile.ts';
	import type { PageProps } from './$types';
	import Asking from './Asking.svelte';
	import Devices from './Devices.svelte';
	import PhotoSetting from './PhotoSetting.svelte';
	import SettingRow from './SettingRow.svelte';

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
<div class="columns">
	<section aria-labelledby="pictures-title">
		<h2 id="pictures-title">{t.pictures}</h2>
		<PhotoSetting photo={data.person?.photo ?? null} {answer} {send} />
		<SettingRow id="adult" title={t.adult.title} hint={t.adult.hint}>
			{#snippet control()}
				<form method="POST" action="?/adult" use:enhance={send()}>
					<input type="hidden" name="wanted" value={showAdult ? 'no' : 'yes'} />
					<button
						class="switch"
						role="switch"
						aria-checked={showAdult}
						aria-labelledby="adult-title"
						aria-describedby="adult-hint"
					>
						<span></span>
					</button>
				</form>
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
					about="delete"
					question={t.delete.ask}
					yes={t.delete.yes}
					action="?/delete"
					cancel={profileAddress('settings', { all: data.all })}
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

	/* What a button did, said where it is. */
	.columns :global(.result),
	.result {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.columns :global(.result:empty) {
		display: none;
	}

	.columns :global(.result p) {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		color: var(--text);
		font-size: 16px;
		line-height: 24px;
	}

	.columns :global(.result svg) {
		color: var(--success);
	}

	.columns :global(.wrong),
	.columns :global(.wrong svg),
	.wrong {
		flex-wrap: nowrap;
		gap: 8px;
		color: var(--danger);
	}

	.columns :global(.control .button) {
		min-height: 48px;
		padding-inline: 16px;
		font-size: 16px;
	}

	.button.danger {
		color: var(--danger);
	}

	.switch {
		width: 52px;
		height: 44px;
		display: grid;
		align-items: center;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}

	.switch span {
		position: relative;
		height: 30px;
		border: 1px solid var(--border-hover);
		border-radius: var(--radius);
		background: var(--field);
		transition: background-color 0.12s;
	}

	.switch span::after {
		content: '';
		position: absolute;
		top: 4px;
		left: 4px;
		width: 20px;
		height: 20px;
		border-radius: 4px;
		background: var(--text-2);
		transition: transform 0.12s;
	}

	.switch:hover span {
		background: var(--surface-2);
	}

	.switch[aria-checked='true'] span {
		border-color: var(--primary);
		background: var(--primary);
	}

	.switch[aria-checked='true'] span::after {
		background: var(--on-primary);
		transform: translateX(22px);
	}

	@media (min-width: 1000px) {
		.columns {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-template-rows: auto 1fr;
			gap: 48px 64px;
			align-items: start;
		}

		.side {
			grid-area: 1 / 2 / 3;
		}
	}
</style>
