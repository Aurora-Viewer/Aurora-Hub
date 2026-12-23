<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import { testAddress } from '#lib/address.ts';
	import { LONGEST_COMMENT } from '#lib/board.ts';
	import { VERDICT_LOOKS } from '#lib/components/looks.ts';
	import { sayWhy } from '#lib/components/refused.ts';
	import { typed } from '#lib/form.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { VERDICTS, type AnswerRefused, type TestAnswer, type TestPage } from '#lib/tests.ts';
	import type { WritingBox } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';

	// How it went, in one press, and more words for who has them.
	interface Props {
		test: TestPage;
		/** The answer they gave before. */
		mine: TestAnswer | undefined;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: AnswerRefused | undefined;
		ondone: () => unknown;
		oncancel: () => unknown;
	}
	let { test, mine, refused, ondone, oncancel }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);

	// An answer about the steps of before is not one about these.
	const before = $derived(mine?.earlier ? undefined : mine);
	let verdict = $state(untrack(() => refused?.verdict ?? before?.verdict));
	let editor: WritingBox;
	let choices: HTMLFieldSetElement;

	let busy = $state(false);
	let answer = $state<AnswerRefused>();
	const wrong = $derived(answer ?? refused);
	const error = $derived.by(() => {
		if (!wrong) return undefined;
		switch (wrong.why) {
			case 'verdict':
				return t.choose;
			case 'changed':
				return t.changed;
			case 'failed':
				return t.failedToSend;
			default:
				return sayWhy(i18n.t, wrong);
		}
	});
</script>

<form
	method="POST"
	enctype="multipart/form-data"
	action="?/answer"
	use:enhance={({ cancel, formData }) => {
		if (busy) return cancel();
		if (typed(formData, 'body').length > LONGEST_COMMENT) {
			answer = { why: 'long' };
			return cancel();
		}
		busy = true;
		// This box is gone by the time the page is there again.
		const did = ondone;
		return async ({ result, update }) => {
			if (result.type === 'success') {
				await goto(testAddress(test.id), { replace: true, reset: false, refreshAll: true });
				await did();
			} else if (result.type === 'redirect' || result.type === 'error') {
				// It does not ask for them any more, or they are signed out.
				await update();
			} else {
				answer = result.type === 'failure' ? (result.data as AnswerRefused) : { why: 'failed' };
				// The steps they are about to answer for are the new ones.
				if (answer.why === 'changed') await refreshAll();
				if (answer.why === 'verdict') choices.querySelector('input')?.focus();
				else editor.focus();
			}
			busy = false;
		};
	}}
>
	<input type="hidden" name="version" value={test.version} />
	<fieldset bind:this={choices} aria-describedby={error ? 'answer-error' : undefined}>
		<legend>{t.yours}</legend>
		{#each VERDICTS as one (one)}
			{@const { icon: Icon, color } = VERDICT_LOOKS[one]}
			<label style:--look={color}>
				<input
					class="read-out"
					type="radio"
					name="verdict"
					value={one}
					bind:group={verdict}
					onchange={() => (answer = undefined)}
				/>
				<Icon size={20} aria-hidden="true" />{t.verdicts[one]}
			</label>
		{/each}
	</fieldset>
	<!-- There once one of them is chosen, without JavaScript too. -->
	<div class="more">
		<p id="answer-more">{t.more}</p>
		<Editor
			bind:this={editor}
			id="answer"
			name="body"
			text={wrong?.text ?? before?.typed ?? ''}
			pictures={mine?.pictures ?? []}
			labelledby="answer-more"
			placeholder={t.moreExample}
			describedby={error ? 'answer-error' : undefined}
			invalid={wrong?.why === 'long'}
			{busy}
			onchange={() => {
				if (!busy) answer = undefined;
			}}
		/>
	</div>
	{#if error && !busy}
		<p id="answer-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{error}
		</p>
	{/if}
	<div class="send">
		<button class="button" aria-disabled={busy}>
			{#if busy}
				<IconLoader class="spin" size={20} aria-hidden="true" />{t.sending}
			{:else}
				{t.send}
			{/if}
		</button>
		{#if before}
			<a
				class="text-link"
				href={testAddress(test.id)}
				onclick={(event) => {
					event.preventDefault();
					void oncancel();
				}}
			>
				{t.cancel}
			</a>
		{/if}
	</div>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	fieldset {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 8px;
		padding: 0;
		font-size: 17px;
		line-height: 24px;
		font-weight: 600;
	}

	label {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding-inline: 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	label > :global(svg) {
		color: var(--look);
	}

	label:hover {
		border-color: var(--border-hover);
		background: var(--surface-2-hover);
	}

	label:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
	}

	label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.more p {
		margin-bottom: 6px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	/* Nothing to say before that. */
	form:not(:has(label :checked)) :is(.more, .send) {
		display: none;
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

	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}
</style>
