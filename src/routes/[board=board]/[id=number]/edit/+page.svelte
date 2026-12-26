<script lang="ts">
	import { tick, untrack } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import { enhance } from '$app/forms';
	import { beforeNavigate, goto, snapshot } from '$app/navigation';
	import { postAddress } from '#lib/address.ts';
	import { LONGEST_TITLE, MOST_PICTURES } from '#lib/board.ts';
	import PostFields from '#lib/components/PostFields.svelte';
	import { sayStopped } from '#lib/components/refused.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PostDraft, WritingBox } from '#lib/writing/box.ts';
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.correcting);
	const kind = $derived(data.post.kind);

	const start = untrack((): PostDraft & { title: string } => {
		const { title, body, steps, viewer, why, pictures } = data.post;
		return { title, body, steps, viewer, why, pictures: pictures.length, ...form?.sent };
	});
	let title = $state(start.title);
	let draft = $state<PostDraft>({ ...start });
	/** The text or the pictures, even when there are as many of them as before. */
	let written = $state(false);
	const changed = $derived(
		written ||
			title !== start.title ||
			draft.steps !== start.steps ||
			draft.viewer !== start.viewer ||
			draft.why !== start.why
	);

	type Refused = Exclude<ActionData, null>;
	let answer = $state<Refused | 'failed' | 'signed-out'>();
	let sending = $state(false);
	let sent = false;
	let fields: Pick<WritingBox, 'focus' | 'open'>;
	let whole: HTMLFormElement;

	const refused = $derived(typeof answer === 'string' ? undefined : (answer ?? form ?? undefined));
	const wrong = $derived(refused?.wrong);
	const untitled = $derived(wrong?.field === 'title');
	/** What is wrong with all of it, said above the button. */
	const error = $derived.by(() => {
		if (answer === 'signed-out') return t.signedOut;
		if (answer === 'failed') return i18n.t.comments.failed;
		if (refused?.late) return t.late;
		if (refused?.stopped) return sayStopped(i18n.t, refused.stopped);
		if (refused?.wait) return t.tooMany(refused.wait.minutes);
		if (refused?.pictures?.why === 'picture') {
			return i18n.t.editor.wrongPicture(refused.pictures.name);
		}
		if (refused?.pictures) return i18n.t.editor.tooManyPictures(MOST_PICTURES);
		return undefined;
	});

	/** Something is typed: what the server said is about the text of before. */
	function putRight() {
		if (!sending) answer = undefined;
	}

	// What was typed comes back after a reload, without the pictures. Each visit of this page has its own,
	// apart from the one of a new post. Once the post says something else, it is about the text of before.
	interface Kept {
		from: PostDraft & { title: string };
		title: string;
		draft: PostDraft;
	}
	snapshot<Kept>({
		id: 'correction',
		capture: () => ({ from: start, title, draft: $state.snapshot(draft) }),
		restore: (kept) => {
			const same = (Object.keys(start) as (keyof typeof start)[]).every(
				(one) => kept.from[one] === start[one]
			);
			if (!same) return;
			title = kept.title;
			draft = { ...kept.draft, pictures: start.pictures };
			if (kept.draft.body === start.body) return;
			written = true;
			fields.open(kept.draft.body);
		}
	});

	beforeNavigate(({ cancel, type }) => {
		if (sent || !changed) return;
		// When the whole page closes, the browser asks by itself.
		if (type === 'leave' || !confirm(t.leave)) cancel();
	});
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{t.title}</h1>
<p class="intro">{t.hint(i18n.t.status(kind, 'new', null))}</p>

<form
	bind:this={whole}
	method="POST"
	enctype="multipart/form-data"
	oninput={putRight}
	use:enhance={({ cancel }) => {
		if (sending) return cancel();
		sending = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect' && /\/sign-in\b/.test(result.location)) {
				// Going there would lose what was typed.
				answer = 'signed-out';
			} else if (result.type === 'redirect') {
				sent = true;
				// The mouse passed over "Cancel": the page of the post is there already, as it was before.
				const state = changed ? { done: 'corrected' as const } : {};
				const fresh = { refreshAll: true, state };
				// eslint-disable-next-line svelte/no-navigation-without-resolve -- the server gave it whole
				await goto(result.location, fresh);
			} else if (result.type === 'failure') {
				answer = result.data as Refused;
				await tick();
				if (wrong?.field === 'body') fields.focus();
				else whole.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			} else if (result.type === 'error') {
				// What was typed stays, whatever happened.
				answer = 'failed';
			} else {
				await update();
			}
			sending = false;
		};
	}}
>
	<div class="name">
		<label for="title">{t.name}</label>
		<!-- One line, that wraps on a phone. -->
		<textarea
			id="title"
			name="title"
			class="words"
			rows="1"
			autocomplete="off"
			maxlength={LONGEST_TITLE}
			bind:value={title}
			readonly={sending}
			aria-invalid={untitled}
			aria-describedby={untitled ? 'title-error' : undefined}
			onkeydown={(event) => {
				if (event.key !== 'Enter' || event.isComposing) return;
				event.preventDefault();
				whole.requestSubmit();
			}}></textarea>
		{#if untitled}
			<p id="title-error" class="error" role="alert">
				<IconAlert size={20} aria-hidden="true" />{t.nameEmpty}
			</p>
		{/if}
	</div>

	<PostFields
		bind:this={fields}
		{kind}
		bind:draft
		pictures={data.post.pictures}
		{wrong}
		busy={sending}
		wide
		onwrite={() => {
			written = true;
			putRight();
		}}
	/>

	{#if error && !sending}
		<p class="error" role="alert"><IconAlert size={20} aria-hidden="true" />{error}</p>
	{/if}
	<div class="actions">
		<button class="button" aria-disabled={sending}>
			{#if sending}
				<IconLoader class="spin" size={20} aria-hidden="true" />{i18n.t.comments.saving}
			{:else}
				{i18n.t.comments.save}
			{/if}
		</button>
		<a class="button quiet" href={postAddress(data.post)}>{i18n.t.comments.cancel}</a>
	</div>
	<p class="read-out" role="status">{sending ? i18n.t.comments.saving : ''}</p>
</form>

<style>
	.intro {
		margin-top: 8px;
		color: var(--text-2);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 32px;
		margin-top: 32px;
	}

	.name {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	label {
		font-size: 19px;
		line-height: 28px;
		font-weight: 600;
	}

	.name textarea {
		min-height: 52px;
		resize: none;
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
		gap: 12px;
	}

	@media (max-width: 700px) {
		.actions .button {
			flex: 1 1 auto;
		}
	}
</style>
