<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import type { ResolvedPathname } from '$app/types';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import { LONGEST_SENTENCES } from '#lib/progress.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// One question to someone of the team, and what sends the answer. When it takes the place of the
	// buttons, it can be cancelled.
	interface Props {
		action: string;
		label: string;
		hint?: string | undefined;
		example: string;
		send: string;
		/** One word: a line instead of a box. */
		short?: boolean;
		text?: string;
		wrong: string | undefined;
		onsend: SubmitFunction;
		oncancel?: () => void;
		/** The page without the question, when it is in the address. */
		cancel?: ResolvedPathname;
		/** What goes with it. */
		children?: Snippet;
	}
	let {
		action,
		label,
		hint,
		example,
		send,
		short = false,
		text = $bindable(''),
		wrong,
		onsend,
		oncancel,
		cancel,
		children
	}: Props = $props();
	const i18n = getI18n();

	let field = $state<HTMLElement>();
	onMount(() => {
		if (oncancel) field?.focus();
	});
	const described = $derived(
		[wrong && 'team-error', hint && 'team-hint'].filter(Boolean).join(' ') || undefined
	);
</script>

<form method="POST" {action} use:enhance={onsend}>
	{@render children?.()}
	<label for="team-text">{label}</label>
	{#if short}
		<input
			bind:this={field}
			bind:value={text}
			id="team-text"
			name="text"
			autocomplete="off"
			maxlength="200"
			placeholder={example}
			aria-invalid={!!wrong}
			aria-describedby={described}
		/>
	{:else}
		<textarea
			bind:this={field}
			bind:value={text}
			id="team-text"
			name="text"
			rows="4"
			maxlength={LONGEST_SENTENCES}
			placeholder={example}
			aria-invalid={!!wrong}
			aria-describedby={described}></textarea>
	{/if}
	{#if wrong}
		<p id="team-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{wrong}
		</p>
	{/if}
	{#if hint}<p id="team-hint" class="hint">{hint}</p>{/if}
	<div class="buttons">
		<button class="button">{send}</button>
		{#if cancel}
			<a
				class="text-link"
				href={cancel}
				onclick={(event) => {
					event.preventDefault();
					oncancel?.();
				}}
			>
				{i18n.t.teamHalf.cancel}
			</a>
		{:else if oncancel}
			<button type="button" class="text-link" onclick={oncancel}>{i18n.t.teamHalf.cancel}</button>
		{/if}
	</div>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	label {
		font-weight: 600;
	}

	input,
	textarea {
		width: 100%;
		padding: 12px 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
		line-height: 24px;
	}

	textarea {
		resize: vertical;
		/* It grows with the text, where the browser can. */
		field-sizing: content;
		min-height: 98px;
	}

	::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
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

	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		margin-top: 4px;
	}

	.button {
		min-height: 48px;
		padding-inline: 20px;
		font-size: 16px;
	}
</style>
