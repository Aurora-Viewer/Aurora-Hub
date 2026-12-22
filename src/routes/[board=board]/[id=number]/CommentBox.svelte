<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import { LONGEST_COMMENT, type Answer } from '#lib/board.ts';
	import { typed } from '#lib/form.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { readAnswer } from '#lib/stay.ts';

	type Refused =
		| { why: 'empty' | 'long' | 'gone' | 'failed'; text?: string }
		| { why: 'too-many'; minutes: number; text?: string };

	// Where a comment is written, the first time or again.
	interface Props {
		id: string;
		action: string;
		/** The one that is changed. */
		comment?: number;
		text?: string;
		label?: string;
		labelledby?: string;
		describedby?: string;
		placeholder?: string;
		send: string;
		sending: string;
		/** What the server refused, when the page was sent without JavaScript. */
		refused?: Refused | undefined;
		ondone: (answer: Answer | undefined) => unknown;
		oncancel?: () => unknown;
	}
	let {
		id,
		action,
		comment,
		text = '',
		label,
		labelledby,
		describedby,
		placeholder,
		send,
		sending,
		refused,
		ondone,
		oncancel
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.comments);

	let field = $state<HTMLTextAreaElement>();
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
			case 'gone':
				return t.gone;
			case 'failed':
				return t.failed;
			default:
				return undefined;
		}
	});
</script>

<form
	method="POST"
	{action}
	use:enhance={({ cancel, formData }) => {
		if (busy) return cancel();
		if (typed(formData, 'body').length > LONGEST_COMMENT) {
			answer = { why: 'long' };
			return cancel();
		}
		busy = true;
		return async ({ result, update, formElement }) => {
			if (result.type === 'success') {
				await refreshAll();
				answer = undefined;
				formElement.reset();
				await ondone(readAnswer(result.data));
			} else if (result.type === 'redirect') {
				await update();
			} else {
				// What was typed stays, whatever happened.
				answer = result.type === 'failure' ? (result.data as Refused) : { why: 'failed' };
				field?.focus();
			}
			busy = false;
		};
	}}
>
	{#if comment}<input type="hidden" name="id" value={comment} />{/if}
	<div class="field" class:wrong={!!error}>
		<textarea
			bind:this={field}
			{id}
			name="body"
			rows="4"
			{placeholder}
			readonly={busy}
			aria-label={label}
			aria-labelledby={labelledby}
			aria-describedby={[error && `${id}-error`, describedby].filter(Boolean).join(' ') ||
				undefined}
			aria-invalid={wrong?.why === 'empty' || wrong?.why === 'long'}>{wrong?.text ?? text}</textarea
		>
		<div class="foot">
			{#if oncancel}
				<button type="button" class="cancel" onclick={oncancel}>{t.cancel}</button>
			{/if}
			<button class="button" aria-disabled={busy}>
				{#if busy}<IconLoader
						class="spin"
						size={20}
						aria-hidden="true"
					/>{sending}{:else}{send}{/if}
			</button>
		</div>
	</div>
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

	.field {
		overflow: hidden;
		border: 1px solid var(--field-border);
		border-radius: var(--radius-card);
		background: var(--field);
	}

	.field:hover {
		border-color: var(--border-hover);
	}

	.field:focus-within {
		border-color: var(--violet);
	}

	.field.wrong {
		border-color: var(--danger);
	}

	textarea {
		display: block;
		width: 100%;
		min-height: 120px;
		max-height: 60vh;
		padding: 14px 16px;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		resize: vertical;
		/* It grows with what is typed, where the browser knows how. */
		field-sizing: content;
		scroll-margin-block: 160px;
	}

	/* The whole field shows where the typing goes. */
	.field:has(textarea:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	textarea:focus-visible {
		outline: none;
	}

	textarea::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	.foot {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
		padding: 8px;
	}

	.foot .button {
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
