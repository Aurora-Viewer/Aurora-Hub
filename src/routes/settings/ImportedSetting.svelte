<script lang="ts">
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { moderationAddress, settingsAddress } from '#lib/address.ts';
	import type { AiState, ImportedLooks } from '#lib/ai.ts';
	import Asking from '#lib/components/Asking.svelte';
	import Online from '#lib/components/Online.svelte';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// The posts from before the hub: a founder has the AI compare them, once they know about what it costs.
	interface Props {
		looks: ImportedLooks;
		ai: Extract<AiState, { is: 'connected' }>;
		/** The most the AI costs in a month, in dollars. */
		most: number;
		/** What the last press did. */
		came: 'started' | 'stopped' | undefined;
		/** "Look for duplicates" was pressed: it asks once. */
		asking: boolean;
		send: SubmitFunction;
		oncancel: () => void;
	}
	let { looks, ai, most, came, asking, send, oncancel }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings.imported);
	const rest = $derived(Math.max(0, most - ai.spent));
	const waits = $derived(looks.cost > rest);
	const asks = $derived(asking && !looks.goesOn && looks.left > 0);

	// It goes on without this page, which only shows how far it is. The bell gives the page its data again
	// just as often: a value of its own, so that the timer does not start over each time.
	const goesOn = $derived(looks.goesOn);
	$effect(() => {
		if (!goesOn) return;
		const timer = setInterval(() => {
			if (!document.hidden) void refreshAll();
		}, 10_000);
		return () => clearInterval(timer);
	});
</script>

<SettingRow id="imported" title={t.title} hint={t.hint}>
	{#snippet control()}
		{#if looks.goesOn}
			<form method="POST" action="?/stopComparing" use:enhance={send}>
				<button class="button quiet" id="compare" aria-describedby="imported-title">
					{t.stop}
				</button>
			</form>
		{:else if looks.left > 0 && !asks}
			<form method="POST" action="?/compare" use:enhance={send}>
				<button class="button quiet" id="compare" aria-describedby="imported-title">
					{t.start}
				</button>
			</form>
		{/if}
	{/snippet}
	{#if looks.goesOn}
		<Online
			here={!ai.trouble}
			text={t.done(looks.done, looks.done + looks.left)}
			last={ai.trouble && (ai.trouble === 'spent' ? t.atLimit : t.silent)}
		/>
	{:else if looks.left > 0}
		<p>
			{t.left(looks.left)}
			{t.cost(looks.cost, rest)}
			{#if waits}{t.waits}{/if}
		</p>
		{#if asks}
			<Asking
				question={t.ask(looks.left, looks.cost)}
				yes={t.yes}
				safe
				action="?/compare"
				{send}
				cancel={settingsAddress('general')}
				{oncancel}
			>
				<input type="hidden" name="sure" value="yes" />
			</Asking>
		{/if}
	{/if}
	{#if looks.done > 0 && (looks.pairs > 0 || looks.left === 0)}
		<div class="found">
			<p>
				{#if looks.left === 0}{t.over}{/if}
				{t.pairs(looks.pairs)}
			</p>
			{#if looks.pairs > 0}
				<a class="text-link" href={moderationAddress()}>{t.see}</a>
			{/if}
		</div>
	{/if}
	<div class="result" role="status">
		{#if came && (came === 'started') === looks.goesOn}
			<p><IconDone size={20} aria-hidden="true" />{t[came]}</p>
		{/if}
	</div>
</SettingRow>

<style>
	.found {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: 16px;
	}

	p {
		font-size: 16px;
		line-height: 24px;
	}
</style>
