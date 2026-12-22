<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { settingsAddress } from '#lib/address.ts';
	import type { AiCame, AiState } from '#lib/ai.ts';
	import Asking from '#lib/components/Asking.svelte';
	import Online from '#lib/components/Online.svelte';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// The AI of the hub: connected with a key of the team's account.
	interface Props {
		ai: AiState;
		/** The most it costs in a month, in dollars. */
		most: number;
		/** What the field starts with, on a PC. */
		typed: string;
		/** What the last press did. */
		came: AiCame | undefined;
		/** "Disconnect" was pressed: it asks once. */
		asking: boolean;
		send: SubmitFunction;
		oncancel: () => void;
	}
	let { ai, most, typed, came, asking, send, oncancel }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings.ai);
	const wrong = $derived(came !== 'connected' && came !== 'disconnected' ? came : undefined);

	let busy = $state(false);
	/** The key is tried at Anthropic first. */
	const connect: SubmitFunction = (input) => {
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

<SettingRow id="ai" title={t.title} hint={t.hint}>
	{#snippet control()}
		{#if ai.is === 'connected' && !asking}
			<form method="POST" action="?/disconnectAi" use:enhance={send}>
				<button
					class="button quiet"
					id="ask-disconnect-ai"
					aria-labelledby="ask-disconnect-ai ai-title"
				>
					{t.disconnect}
				</button>
			</form>
		{/if}
	{/snippet}
	{#if ai.is === 'unreachable'}
		<Online here={false} text={t.unreachable} />
	{:else if ai.is === 'connected'}
		<Online
			here={!ai.trouble}
			text={ai.trouble ? t.trouble[ai.trouble] : t.connected(ai.end)}
			last={t.spent(ai.spent, most)}
		/>
		{#if asking}
			<Asking
				question={t.ask}
				yes={t.yes}
				action="?/disconnectAi"
				{send}
				cancel={settingsAddress('general')}
				{oncancel}
			>
				<input type="hidden" name="sure" value="yes" />
			</Asking>
		{/if}
	{:else}
		<form class="connect" method="POST" action="?/connectAi" use:enhance={connect}>
			<label for="ai-key">{t.key}</label>
			<div>
				<input
					id="ai-key"
					name="key"
					type="password"
					value={typed}
					autocomplete="off"
					spellcheck="false"
					required
					aria-invalid={!!wrong}
					aria-describedby={wrong ? 'ai-wrong ai-key-hint' : 'ai-key-hint'}
				/>
				<button class="button quiet" aria-disabled={busy}>{t.connect}</button>
			</div>
			<p id="ai-key-hint">{t.keyHint}</p>
		</form>
	{/if}
	<div class="result" role="status">
		{#if came && !wrong}
			<p><IconDone size={20} aria-hidden="true" />{t.came[came]}</p>
		{/if}
	</div>
	{#if wrong}
		<p id="ai-wrong" class="result wrong" role="alert">
			<IconAlert size={20} aria-hidden="true" />{t.came[wrong]}
		</p>
	{/if}
</SettingRow>

<style>
	.connect {
		display: flex;
		flex-direction: column;
		gap: 8px;
		/* On a phone, the field gives way to the button. */
		min-width: 0;
	}

	.connect label {
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.connect div {
		display: flex;
		gap: 12px;
	}

	.connect input {
		flex: 1;
		min-width: 0;
		height: 48px;
		padding-inline: 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
	}

	.connect input:focus {
		border-color: var(--violet);
	}

	.connect input[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.connect .button {
		min-height: 48px;
		padding-inline: 16px;
		font-size: 16px;
	}

	.connect p {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}
</style>
