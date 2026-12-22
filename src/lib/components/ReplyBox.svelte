<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import { LONGEST_COMMENT } from '#lib/board.ts';
	import { typed } from '#lib/form.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MessageRefused, RequestAnswer } from '#lib/requests.ts';
	import type { WritingBox, Written } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';
	import { sayWhy } from './refused.ts';

	// Where someone goes on with a private request.
	interface Props {
		action: string;
		label: string;
		placeholder: string;
		send: string;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: MessageRefused | undefined;
		ondone: (answer: RequestAnswer) => void;
		/** Above the box, for the team. */
		tools?: Snippet;
	}
	let { action, label, placeholder, send, refused, ondone, tools }: Props = $props();
	const i18n = getI18n();

	let editor: WritingBox;
	let text = '';
	let busy = $state(false);
	let answer = $state<MessageRefused>();
	const wrong = $derived(answer ?? refused);

	// For the page around it: AnsweringBox, in #lib/writing/box.ts.
	export function focus() {
		editor.focus();
	}
	export function add(more: string) {
		text = [text.trim(), more].filter(Boolean).join('\n\n');
		editor.open(text);
		editor.focus();
	}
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
				text = '';
				editor.clear();
				ondone(result.data as RequestAnswer);
			} else if (result.type === 'redirect') {
				await update();
			} else {
				// What was typed stays, whatever happened.
				answer = result.type === 'failure' ? (result.data as MessageRefused) : { why: 'failed' };
				editor.focus();
			}
			busy = false;
		};
	}}
>
	{@render tools?.()}
	<Editor
		bind:this={editor}
		id="reply"
		name="body"
		text={wrong?.text}
		{label}
		describedby={wrong && 'reply-error'}
		{placeholder}
		invalid={wrong?.why === 'empty' || wrong?.why === 'long'}
		{busy}
		onchange={(written: Written) => {
			({ text } = written);
			// What was wrong is being put right.
			if (!busy) answer = undefined;
		}}
	>
		{#snippet actions()}
			<button class="button" aria-disabled={busy}>
				{#if busy}
					<IconLoader class="spin" size={20} aria-hidden="true" />{i18n.t.requests.sending}
				{:else}
					{send}
				{/if}
			</button>
		{/snippet}
	</Editor>
	{#if wrong && !busy}
		<p id="reply-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{sayWhy(i18n.t, wrong)}
		</p>
	{/if}
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.button {
		min-height: 44px;
		padding-inline: 20px;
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
