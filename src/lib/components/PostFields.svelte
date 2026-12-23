<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import { LONGEST_BODY, LONGEST_MORE, type Kind, type PictureRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { readViewer } from '#lib/viewer.ts';
	import type { PostDraft, WritingBox, Written } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';

	// What a post says besides its title: written the first time (routes/post), or changed.
	interface Props {
		kind: Kind;
		draft: PostDraft;
		/** The pictures it already has, when it is changed. */
		pictures?: PictureRow[];
		/** The field the server refused, and why. */
		wrong?: { field: string; why: string } | undefined;
		/** It is being sent. */
		busy?: boolean;
		/** Beside the text, on a screen that has the room, and not under it. */
		wide?: boolean;
		/** The text or the pictures changed. */
		onwrite?: () => void;
	}
	let {
		kind,
		draft = $bindable(),
		pictures,
		wrong,
		busy = false,
		wide = false,
		onwrite
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.posting);

	let editor: WritingBox;
	const wrongText = $derived.by(() => {
		if (wrong?.why === 'empty') return t.empty[kind];
		return i18n.t.comments.long(wrong?.field === 'body' ? LONGEST_BODY : LONGEST_MORE);
	});

	/** To the text, where the cursor has to be put by its editor. */
	export function focus() {
		editor.focus();
	}
	export function open(text: string) {
		editor.open(text);
	}
</script>

{#snippet wrongLine(id: string)}
	<p {id} class="error" role="alert"><IconAlert size={20} aria-hidden="true" />{wrongText}</p>
{/snippet}

{#snippet more(name: 'steps' | 'why', label: string, hint: string | undefined, example: string)}
	{@const isWrong = wrong?.field === name}
	<div class="field">
		<label for={name}>{label} <span>{t.optional}</span></label>
		<textarea
			id={name}
			{name}
			rows="3"
			bind:value={draft[name]}
			placeholder={example}
			readonly={busy}
			aria-invalid={isWrong}
			aria-describedby={[isWrong && `${name}-error`, hint && `${name}-hint`]
				.filter(Boolean)
				.join(' ') || undefined}></textarea>
		{#if isWrong}{@render wrongLine(`${name}-error`)}{/if}
		{#if hint}<p id="{name}-hint" class="hint">{hint}</p>{/if}
	</div>
{/snippet}

<div class="fields" class:wide>
	<div class="field">
		<h2 id="body-title">{t.body[kind]}</h2>
		<p id="body-hint" class="hint">{t.bodyHint[kind]}</p>
		<Editor
			bind:this={editor}
			id="body"
			name="body"
			text={draft.body}
			{pictures}
			tall
			labelledby="body-title"
			describedby={wrong?.field === 'body' ? 'body-error body-hint' : 'body-hint'}
			placeholder={t.bodyExample[kind]}
			invalid={wrong?.field === 'body'}
			{busy}
			onchange={(what: Written) => {
				draft.body = what.text;
				draft.pictures = what.pictures;
				onwrite?.();
			}}
		/>
		{#if wrong?.field === 'body'}{@render wrongLine('body-error')}{/if}
	</div>

	<div class="others">
		{#if kind === 'problem'}
			{@render more('steps', t.steps, t.stepsHint, t.stepsExample)}
			<div class="field">
				<label for="viewer">{t.viewer} <span>{t.optional}</span></label>
				<textarea
					id="viewer"
					name="viewer"
					class="line"
					rows="1"
					bind:value={draft.viewer}
					placeholder={t.viewerExample}
					readonly={busy}
					spellcheck="false"
					aria-describedby="viewer-hint"
					onpaste={(event) => {
						// The long text of the viewer becomes one line, without the place.
						const pasted = event.clipboardData?.getData('text/plain') ?? '';
						if (!pasted.trim().includes('\n')) return;
						event.preventDefault();
						draft.viewer = readViewer(pasted);
					}}></textarea>
				<p id="viewer-hint" class="hint">{t.viewerHint}</p>
			</div>
		{:else}
			{@render more('why', t.why, undefined, t.whyExample)}
		{/if}
	</div>
</div>

<style>
	.fields,
	.others {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}

	.field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	h2,
	label {
		font-size: 19px;
		line-height: 28px;
		font-weight: 600;
	}

	label span {
		color: var(--text-3);
		font-size: 16px;
		font-weight: 400;
	}

	.hint {
		max-width: 720px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	textarea {
		display: block;
		width: 100%;
		min-height: 104px;
		max-height: 60vh;
		padding: 12px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		resize: vertical;
		field-sizing: content;
	}

	textarea.line {
		min-height: 52px;
		resize: none;
	}

	textarea:hover {
		border-color: var(--border-hover);
	}

	textarea:focus {
		border-color: var(--violet);
	}

	textarea[aria-invalid='true'] {
		border-color: var(--danger);
	}

	textarea::placeholder {
		color: var(--text-3);
		opacity: 1;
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

	@media (min-width: 1100px) {
		.wide {
			display: grid;
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			gap: 48px;
			align-items: start;
		}
	}
</style>
