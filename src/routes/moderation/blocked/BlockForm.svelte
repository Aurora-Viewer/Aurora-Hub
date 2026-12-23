<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import { postAddress } from '#lib/address.ts';
	import { LENGTHS, type BlockAnswer, type ToBlock } from '#lib/blocks.ts';
	import ChoiceChips from '#lib/components/ChoiceChips.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { FAULTS, LONGEST_REPORT } from '#lib/reports.ts';
	import type { ActionData } from './$types';

	// Why, and for how long. The one who is blocked reads both.
	interface Props {
		asked: ToBlock;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: ActionData;
		ondone: (answer: BlockAnswer) => Promise<void>;
	}
	let { asked, refused, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blocks);

	type Wrong = Extract<BlockAnswer, { why: unknown }>;
	const first = untrack(() => (refused?.why ? refused : undefined));
	let latest = $state<Wrong | undefined>(first);
	let fault = $state(first?.sent?.fault ?? '');
	let days = $state(first?.sent?.days ?? String(LENGTHS[0]));
	const error = $derived.by(() => {
		if (latest?.why === 'long') return i18n.t.comments.long(LONGEST_REPORT);
		if (latest?.why === 'fault' || latest?.why === 'words') return t.wrong[latest.why];
		return latest?.why === 'failed' ? i18n.t.comments.failed : undefined;
	});

	let whole = $state<HTMLFormElement>();
	let busy = $state(false);
	const send: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') {
				await ondone(result.data as BlockAnswer);
			} else if (result.type === 'redirect') {
				await update();
			} else {
				latest = result.type === 'failure' ? (result.data as Wrong) : { why: 'failed' };
				// Somebody was faster, or they left: the page says it.
				if (latest.why === 'already' || latest.why === 'gone') await refreshAll();
				else if (latest.why !== 'failed') {
					const field = latest.why === 'fault' ? 'input[name="fault"]' : 'input[name="words"]';
					whole?.querySelector<HTMLElement>(field)?.focus();
				}
			}
			busy = false;
		};
	};
</script>

<form
	bind:this={whole}
	method="POST"
	action="?/block&{asked.commentId ? 'comment' : 'post'}={asked.commentId ?? asked.post.id}"
	use:enhance={send}
>
	<ChoiceChips
		name="fault"
		legend={t.reason}
		choices={FAULTS.map((one) => ({ value: one, label: i18n.t.reporting.faults[one] }))}
		bind:value={fault}
		describedby={error ? 'block-error' : undefined}
		onchoose={() => (latest = undefined)}
	/>
	<label class="more">
		{t.words}
		<input
			class="words"
			name="words"
			maxlength={LONGEST_REPORT}
			autocomplete="off"
			value={first?.sent?.words ?? ''}
			aria-invalid={latest?.why === 'words' || latest?.why === 'long'}
			aria-describedby={error ? 'block-error' : 'block-who'}
		/>
		<span id="block-who">{t.wordsHint}</span>
	</label>
	{#if error}
		<p id="block-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{error}
		</p>
	{/if}
	<ChoiceChips
		name="days"
		legend={t.days}
		choices={LENGTHS.map((one) => ({ value: String(one), label: t.length(one) }))}
		bind:value={days}
	/>
	<div class="send">
		<button class="button" aria-disabled={busy}>{t.block(asked.username)}</button>
		<a class="text-link" href={postAddress(asked.post)}>{i18n.t.profile.cancel}</a>
	</div>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.more {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-weight: 600;
	}

	.more span {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 400;
	}

	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.error > :global(svg) {
		flex: none;
		margin-top: 1px;
	}

	.send {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 20px;
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}
</style>
