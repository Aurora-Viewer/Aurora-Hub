<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { onDestroy, tick } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { TakenBack } from '#lib/importing.ts';
	import ProgressBar from './ProgressBar.svelte';
	import { send } from './sending.ts';

	// Removes what was imported, a part after the other. It cannot be undone, so it asks first.
	interface Props {
		address: string;
		/** How many would go, and how many stay whatever happens. */
		brought: Omit<TakenBack, 'gone'>;
		busy: boolean;
		onremoved: () => void;
	}
	let { address, brought, busy = $bindable(), onremoved }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.importing);

	let asking = $state(false);
	let gone = $state(0);
	let all = $state(0);
	let ended = $state<'done' | 'failed'>();
	let whole = $state<HTMLElement>();
	const leaving = new AbortController();
	onDestroy(() => {
		leaving.abort();
	});

	async function ask(wanted: boolean) {
		asking = wanted;
		ended = undefined;
		await tick();
		if (wanted) whole?.focus();
		else document.getElementById('take-back')?.focus();
	}

	function cancelOnEscape(event: KeyboardEvent) {
		if (asking && event.key === 'Escape') void ask(false);
	}

	async function remove() {
		asking = false;
		busy = true;
		gone = 0;
		all = brought.left;
		let left = all;
		while (left > 0) {
			const sent = await send<TakenBack>(
				address,
				{ method: 'DELETE' },
				{ signal: leaving.signal, onwait: () => undefined }
			);
			if (sent.is !== 'done') break;
			gone += sent.answer.gone;
			({ left } = sent.answer);
			// Nothing moves any more: it does not turn for ever.
			if (sent.answer.gone === 0) break;
		}
		await refreshAll();
		onremoved();
		ended = left === 0 ? 'done' : 'failed';
		busy = false;
		await tick();
		whole?.focus();
	}
</script>

<svelte:window onkeydown={cancelOnEscape} />

<section bind:this={whole} tabindex="-1" aria-labelledby="take-back-title">
	<SettingRow
		id="take-back"
		title={t.back}
		hint={brought.left > 0 || busy ? t.backHint : t.noneLeft}
	>
		{#snippet control()}
			{#if !asking && !busy && brought.left > 0}
				<button id="take-back" type="button" class="text-link" onclick={() => void ask(true)}>
					{t.remove}
				</button>
			{/if}
		{/snippet}
		{#if busy}
			<ProgressBar label={t.back} part={all ? gone / all : 1} text={t.removing(gone, all)} />
		{:else if asking}
			<div class="asking" role="group" aria-labelledby="take-back-question">
				<p id="take-back-question">{t.ask(brought.left)}</p>
				<div>
					<button type="button" class="button destroy" onclick={() => void remove()}>
						{t.yes}
					</button>
					<button type="button" class="text-link" onclick={() => void ask(false)}>
						{t.cancel}
					</button>
				</div>
			</div>
		{/if}
		{#if brought.stay > 0 && !busy}<p class="stay">{t.stay(brought.stay)}</p>{/if}
		<div class="result" role="status">
			{#if ended === 'done'}
				<p><IconDone size={20} aria-hidden="true" />{t.removed(gone)}</p>
			{/if}
		</div>
		{#if ended === 'failed'}
			<p class="result wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" />{i18n.t.teamHalf.failed}
			</p>
		{/if}
	</SettingRow>
</section>

<style>
	section {
		margin-top: 48px;
		border-top: 1px solid var(--divider);
	}

	section:focus {
		outline: none;
	}

	.asking {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.asking div {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
	}

	.asking .button {
		min-height: 48px;
		font-size: 16px;
	}

	.stay {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}
</style>
