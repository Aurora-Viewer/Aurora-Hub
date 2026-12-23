<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import { enhance } from '$app/forms';
	import { feedAddress } from '#lib/address.ts';
	import { LONGEST_COMMENT, type PictureRow } from '#lib/board.ts';
	import { sayWhy } from '#lib/components/refused.ts';
	import type { FeedAnswer, FeedPlace, FeedRefused } from '#lib/feed.ts';
	import { typed } from '#lib/form.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { WritingBox, Written } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';
	import { actionOf, closed, show, type Drafts } from './acting.ts';

	// Where a post of the wall or a comment is written, the first time or again.
	interface Props {
		/** What it is for, with its number: the box and what was typed in it go by this name. */
		id: string;
		action: 'post' | 'edit' | 'comment' | 'editComment';
		place: FeedPlace;
		/** What the form is about: the post under which it is written, or what is changed. */
		on?: number;
		text?: string;
		pictures?: PictureRow[];
		/** The problem or the idea the post is about, as its number. */
		about?: string;
		label?: string;
		labelledby?: string;
		placeholder?: string;
		send: string;
		sending: string;
		/** What the server refused, when the page was sent without JavaScript. */
		refused?: FeedRefused | undefined;
		drafts: Drafts;
		/** How the page is once it is sent. */
		after?: FeedPlace;
		/** The page has it already. */
		ondone: (answer: FeedAnswer) => unknown;
		oncancel: () => unknown;
	}
	let {
		id,
		action,
		place,
		on,
		text = '',
		pictures = [],
		about = '',
		label,
		labelledby,
		placeholder,
		send,
		sending,
		refused,
		drafts,
		after = closed(place),
		ondone,
		oncancel
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.feed);
	const ofPost = $derived(action === 'post' || action === 'edit');

	const draft = untrack(() => drafts.get(id));
	let linked = $state(untrack(() => refused?.about ?? draft?.about ?? about));
	let written = $state(untrack(() => ({ text, pictures: pictures.length })));

	let editor: WritingBox;
	let field = $state<HTMLInputElement>();
	onMount(() => {
		editor.focus();
	});

	let busy = $state(false);
	let answer = $state<FeedRefused | 'signed-out'>();
	const wrong = $derived(answer === 'signed-out' ? undefined : (answer ?? refused));
	const error = $derived.by(() => {
		if (answer === 'signed-out') return i18n.t.posting.signedOut;
		if (!wrong) return undefined;
		switch (wrong.why) {
			case 'gone':
				return action === 'editComment' ? i18n.t.comments.gone : t.gone;
			case 'about':
				return t.noSuch;
			case 'too-many':
				return i18n.t.profile.photo.tooMany(wrong.minutes);
			default:
				return sayWhy(i18n.t, wrong);
		}
	});

	/** Something is typed: what was wrong is being put right, and this is not lost. */
	function keep() {
		if (busy) return;
		answer = undefined;
		const same = written.text === text && written.pictures === pictures.length && linked === about;
		if (same) drafts.delete(id);
		else drafts.set(id, { ...written, about: linked });
	}
	function cancel(event: MouseEvent) {
		event.preventDefault();
		drafts.delete(id);
		void oncancel();
	}
</script>

<form
	method="POST"
	enctype="multipart/form-data"
	action={actionOf(action, after)}
	use:enhance={({ cancel: stop, formData }) => {
		if (busy) return stop();
		if (typed(formData, 'body').length > LONGEST_COMMENT) {
			answer = { why: 'long' };
			return stop();
		}
		busy = true;
		// This box is gone by the time the page is there again.
		const did = ondone;
		return async ({ result }) => {
			if (result.type === 'success') {
				drafts.delete(id);
				await show(after, true);
				await did(result.data as FeedAnswer);
			} else if (result.type === 'redirect') {
				// Going there would lose what was typed.
				answer = 'signed-out';
			} else {
				answer = result.type === 'failure' ? (result.data as FeedRefused) : { why: 'failed' };
				if (answer.why === 'about') field?.focus();
				else editor.focus();
			}
			busy = false;
		};
	}}
>
	{#if on}<input type="hidden" name="id" value={on} />{/if}
	{#if !ofPost}<p id="{id}-hint" class="read-out">{t.hint}</p>{/if}
	<Editor
		bind:this={editor}
		{id}
		name="body"
		text={wrong?.text ?? draft?.text ?? text}
		{pictures}
		noPictures={!ofPost}
		hint={ofPost ? undefined : ''}
		{placeholder}
		{label}
		{labelledby}
		describedby={[error && wrong?.why !== 'about' && `${id}-error`, `${id}-hint`]
			.filter(Boolean)
			.join(' ')}
		invalid={wrong?.why === 'empty' || wrong?.why === 'long'}
		{busy}
		onchange={(what: Written) => {
			written = what;
			keep();
		}}
		actions={ofPost ? undefined : buttons}
	/>
	{#if wrong?.why !== 'about'}{@render trouble()}{/if}
	{#if ofPost}
		<div class="about">
			<label for="{id}-about">{t.about}</label>
			<input
				bind:this={field}
				id="{id}-about"
				name="about"
				type="text"
				autocomplete="off"
				placeholder={t.aboutExample}
				aria-invalid={wrong?.why === 'about'}
				aria-describedby={wrong?.why === 'about' ? `${id}-error` : undefined}
				bind:value={linked}
				oninput={keep}
			/>
		</div>
	{/if}
	{#if wrong?.why === 'about'}{@render trouble()}{/if}
	{#if ofPost}
		<div class="actions">
			<p id="{id}-hint">{t.hint}</p>
			{@render buttons()}
		</div>
	{/if}
</form>

{#snippet trouble()}
	{#if error && !busy}
		<p id="{id}-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{error}
		</p>
	{/if}
{/snippet}

{#snippet buttons()}
	<a
		class="cancel"
		href={feedAddress(closed(place))}
		data-sveltekit-reset="false"
		data-sveltekit-replacestate
		onclick={cancel}
	>
		{i18n.t.comments.cancel}
	</a>
	<button class="button" aria-disabled={busy}>
		{#if busy}
			<IconLoader class="spin" size={20} aria-hidden="true" />{sending}
		{:else}
			{send}
		{/if}
	</button>
{/snippet}

<style>
	form {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.about {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 4px 16px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	input[type='text'] {
		width: 100%;
		height: 44px;
		padding-inline: 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text);
		font-size: 16px;
	}

	input[type='text']:hover {
		border-color: var(--border-hover);
	}

	input[type='text']:focus {
		border-color: var(--violet);
	}

	input[type='text'][aria-invalid='true'] {
		border-color: var(--danger);
	}

	input::placeholder {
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

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
	}

	.actions p {
		flex: 1 1 260px;
		min-width: 0;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.button {
		min-height: 44px;
		padding-inline: 20px;
	}

	.cancel {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 12px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	.cancel:hover {
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	@media (max-width: 700px) {
		.about {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
