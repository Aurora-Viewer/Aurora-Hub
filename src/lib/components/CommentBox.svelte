<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import { LONGEST_COMMENT, MOST_PICTURES, type Answer, type PictureRow } from '#lib/board.ts';
	import { typed } from '#lib/form.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Stopped } from '#lib/settings.ts';
	import { readAnswer } from '#lib/stay.ts';
	import type { WritingBox } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';
	import { sayStopped } from './refused.ts';

	type Refused =
		| { why: 'empty' | 'long' | 'gone' | 'failed' | 'pictures' | Stopped; text?: string }
		| { why: 'picture'; name: string; text?: string }
		| { why: 'too-many'; minutes: number; text?: string };

	// Where a comment is written, the first time or again.
	interface Props {
		id: string;
		action: string;
		/** The one that is changed. */
		comment?: number;
		/** The question it answers. */
		answerTo?: number;
		text?: string;
		pictures?: PictureRow[];
		/** The cursor goes there at once. */
		focus?: boolean;
		label?: string;
		labelledby?: string;
		describedby?: string;
		placeholder?: string;
		send: string;
		sending: string;
		/** Something else on the page matters more. */
		calm?: boolean;
		/** What the server refused, when the page was sent without JavaScript. */
		refused?: Refused | undefined;
		ondone: (answer: Answer | undefined) => unknown;
		oncancel?: () => unknown;
	}
	let {
		id,
		action,
		comment,
		answerTo,
		text = '',
		pictures = [],
		focus = false,
		label,
		labelledby,
		describedby,
		placeholder,
		send,
		sending,
		calm = false,
		refused,
		ondone,
		oncancel
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.comments);

	let editor: WritingBox;
	onMount(() => {
		if (focus) editor.focus();
	});
	let busy = $state(false);
	let answer = $state<Refused>();
	const wrong = $derived(answer ?? refused);
	const error = $derived.by(() => {
		switch (wrong?.why) {
			case 'empty':
				return t.empty;
			case 'long':
				return t.long(LONGEST_COMMENT);
			case 'too-many':
				return t.tooMany(wrong.minutes);
			case 'pictures':
				return i18n.t.editor.tooManyPictures(MOST_PICTURES);
			case 'picture':
				return i18n.t.editor.wrongPicture(wrong.name);
			case 'gone':
				return t.gone;
			case 'read-only':
			case 'blocked':
				return sayStopped(i18n.t, wrong.why);
			case 'failed':
				return t.failed;
			default:
				return undefined;
		}
	});
</script>

<form
	method="POST"
	enctype="multipart/form-data"
	{action}
	use:enhance={({ cancel, formData }) => {
		if (busy) return cancel();
		if (typed(formData, 'body').length > LONGEST_COMMENT) {
			answer = { why: 'long' };
			return cancel();
		}
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') {
				await refreshAll();
				answer = undefined;
				editor.clear();
				await ondone(readAnswer(result.data));
			} else if (result.type === 'redirect') {
				await update();
			} else {
				// What was typed stays, whatever happened.
				answer = result.type === 'failure' ? (result.data as Refused) : { why: 'failed' };
				editor.focus();
			}
			busy = false;
		};
	}}
>
	{#if comment}<input type="hidden" name="id" value={comment} />{/if}
	{#if answerTo}<input type="hidden" name="answer" value={answerTo} />{/if}
	<Editor
		bind:this={editor}
		{id}
		name="body"
		text={wrong?.text ?? text}
		{pictures}
		{placeholder}
		{label}
		{labelledby}
		describedby={[error && `${id}-error`, describedby].filter(Boolean).join(' ') || undefined}
		invalid={wrong?.why === 'empty' || wrong?.why === 'long'}
		{busy}
		toolsBelow
		onchange={() => {
			// What was wrong is being put right.
			if (!busy) answer = undefined;
		}}
	>
		{#snippet actions()}
			{#if oncancel}
				<button type="button" class="cancel" onclick={oncancel}>{t.cancel}</button>
			{/if}
			<button class="button" class:quiet={calm} aria-disabled={busy}>
				{#if busy}<IconLoader
						class="spin"
						size={20}
						aria-hidden="true"
					/>{sending}{:else}{send}{/if}
			</button>
		{/snippet}
	</Editor>
	{#if error && !busy}
		<p id="{id}-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{error}
		</p>
	{/if}
</form>

<style>
	form {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.button {
		min-height: 44px;
		padding-inline: 20px;
	}

	.cancel {
		min-height: 44px;
		padding-inline: 12px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	.cancel:hover {
		background: var(--surface-2);
		color: var(--text);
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
