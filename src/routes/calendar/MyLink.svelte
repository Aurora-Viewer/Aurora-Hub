<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// The address for someone's own calendar app. Whoever has it can read the calendar, so the hub
	// shows it once, and a new one stops the old one.
	interface Props {
		linked: boolean;
		/** The one that was just made, without its "https://". */
		made: { link: string; secure: boolean } | undefined;
		stopped: boolean;
		send: SubmitFunction;
	}
	let { linked, made, stopped, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar.link);
	const address = $derived(made && `${made.secure ? 'https' : 'http'}://${made.link}`);

	let field = $state<HTMLInputElement>();
	let copied = $state(false);

	async function copy() {
		field?.select();
		try {
			await navigator.clipboard.writeText(address ?? '');
			copied = true;
		} catch {
			// It is selected: Ctrl+C does it.
		}
	}
</script>

<SettingRow id="calendar-link" title={t.title} hint={linked && !made ? t.hintMade : t.hint}>
	{#snippet control()}
		{#if linked}
			<form method="POST" action="?/unlink" use:enhance={send}>
				<button class="text-link">{t.stop}</button>
			</form>
		{/if}
		{#if !made}
			<form method="POST" action="?/link" use:enhance={send}>
				<button class="button quiet">{linked ? t.renew : t.make}</button>
			</form>
		{/if}
	{/snippet}
	{#if made}
		<div class="made">
			<label for="calendar-address">{t.label}</label>
			<div class="copy">
				<input
					bind:this={field}
					id="calendar-address"
					type="text"
					readonly
					value={address}
					aria-describedby="calendar-once"
					onfocus={() => field?.select()}
				/>
				<button type="button" class="button quiet" onclick={copy}>
					<span role="status">{copied ? t.copied : t.copy}</span>
				</button>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- it opens an app -->
				<a class="text-link" href="webcal://{made.link}">{t.open}</a>
			</div>
			<p id="calendar-once">{t.once}</p>
		</div>
	{:else if stopped}
		<p role="status">{t.stopped}</p>
	{/if}
</SettingRow>

<style>
	.made {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-top: 8px;
	}

	label {
		font-weight: 600;
	}

	.copy {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}

	input {
		flex: 1 1 280px;
		min-width: 0;
		min-height: 52px;
		padding: 12px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text-2);
		text-overflow: ellipsis;
	}

	p {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}
</style>
