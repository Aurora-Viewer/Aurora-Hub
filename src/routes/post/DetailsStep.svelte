<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import { postingAction, postingAddress, type Posting } from '#lib/address.ts';
	import { MOST_PICTURES } from '#lib/board.ts';
	import PostFields from '#lib/components/PostFields.svelte';
	import { sayStopped } from '#lib/components/refused.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PostDraft, WritingBox } from '#lib/writing/box.ts';
	import type { ActionData } from './$types';
	import SamePost from './SamePost.svelte';

	// The second step: the details, then one last look at the posts that say the same thing.
	interface Props {
		posting: Posting;
		draft: PostDraft;
		/** What the server refused, when the page was sent without JavaScript. */
		form: ActionData;
		/** A moderator reads it before everyone. */
		held: boolean;
		onsent: () => void;
	}
	let { posting, draft = $bindable(), form, held, onsent }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.posting);
	const kind = $derived(posting.kind);

	type Refused = Exclude<ActionData, null>;
	let answer = $state<Refused | 'failed' | 'signed-out'>();
	let different = $state<number[]>(untrack(() => form?.different ?? []));
	let sending = $state(false);
	let heading: HTMLHeadingElement;
	let fields: Pick<WritingBox, 'focus' | 'open'>;
	let whole: HTMLFormElement;

	untrack(() => {
		if (form?.sent) draft = { ...draft, ...form.sent };
	});

	const refused = $derived(typeof answer === 'string' ? undefined : (answer ?? form ?? undefined));
	const wrong = $derived(refused?.wrong);
	const same = $derived(
		refused?.same && !different.includes(refused.same.id) ? refused.same : undefined
	);
	/** What is wrong with all of it, said above the button. */
	const error = $derived.by(() => {
		if (answer === 'signed-out') return t.signedOut;
		if (answer === 'failed') return i18n.t.comments.failed;
		if (refused?.stopped) return sayStopped(i18n.t, refused.stopped);
		if (refused?.full) return t.full.text;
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

	/** Brings the person to what needs them. */
	async function show() {
		await tick();
		if (wrong?.field === 'body') fields.focus();
		else whole.querySelector<HTMLElement>('[aria-invalid="true"], .ask h2')?.focus();
	}

	export function focus() {
		heading.focus();
	}
	export function open(text: string) {
		fields.open(text);
	}
</script>

<div class="heading">
	<h1 bind:this={heading} tabindex="-1">{t.details}</h1>
	<p>
		<span>{posting.title}</span>
		<a
			class="change"
			href={postingAddress({ ...posting, step: 1 })}
			title={t.change}
			aria-label={t.change}
		>
			<IconPencil size={20} aria-hidden="true" />
		</a>
	</p>
</div>

<div class="columns">
	<form
		bind:this={whole}
		method="POST"
		enctype="multipart/form-data"
		action={postingAction('create', posting)}
		oninput={putRight}
		use:enhance={({ cancel, submitter }) => {
			if (sending) return cancel();
			if (submitter?.getAttribute('name') === 'different') {
				different.push(Number(submitter.getAttribute('value')));
			}
			sending = true;
			return async ({ result, update }) => {
				if (result.type === 'redirect' && /\/sign-in\b/.test(result.location)) {
					// Going there would lose what was typed.
					answer = 'signed-out';
				} else if (result.type === 'redirect') {
					onsent();
					const done = submitter?.getAttribute('name') === 'same' ? 'joined' : 'created';
					// eslint-disable-next-line svelte/no-navigation-without-resolve -- the server gave it whole
					await goto(result.location, { state: { done } });
				} else if (result.type === 'failure') {
					answer = result.data as Refused;
					void show();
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
		<PostFields bind:this={fields} {kind} bind:draft {wrong} busy={sending} onwrite={putRight} />

		{#each different as id (id)}<input type="hidden" name="different" value={id} />{/each}
		{#if same}
			<section class="ask" aria-labelledby="last-title">
				<h2 id="last-title" tabindex="-1">{t.askLast}</h2>
				<p class="hint">{t.askLastHint}</p>
				<SamePost post={same}>
					<button
						class="button"
						formaction={postingAction('same', posting)}
						name="same"
						value={same.id}
						aria-disabled={sending}
					>
						{same.voted ? t.yesAgain : t.yes}
					</button>
					<button class="button quiet" name="different" value={same.id} aria-disabled={sending}>
						{t.no}
					</button>
				</SamePost>
			</section>
		{/if}

		{#if error && !sending}
			<p class="error" role="alert"><IconAlert size={20} aria-hidden="true" />{error}</p>
		{/if}
		<div class="actions">
			<a class="button quiet" href={postingAddress({ ...posting, step: 1 })}>
				<IconBack size={20} aria-hidden="true" />{t.back}
			</a>
			{#if !same}
				<button class="button" aria-disabled={sending}>
					{#if sending}
						<IconLoader class="spin" size={20} aria-hidden="true" />{t.sending}
					{:else}
						{t.send[kind]}
					{/if}
				</button>
			{/if}
		</div>
		<p class="read-out" role="status">{sending ? t.sending : ''}</p>
	</form>

	<aside aria-labelledby="next-title">
		<h2 id="next-title">{t.after.title}</h2>
		<ol>
			{#each [...(held ? [t.after.held] : []), ...t.after[kind]] as step, index (index)}
				<li><span aria-hidden="true">{index + 1}</span>{step}</li>
			{/each}
		</ol>
	</aside>
</div>

<style>
	.heading {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-bottom: 32px;
	}

	.heading p {
		display: flex;
		align-items: flex-start;
		gap: 4px;
		color: var(--text-2);
		font-size: 19px;
		line-height: 28px;
	}

	.heading p span {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	h1:focus-visible,
	h2:focus-visible {
		outline: none;
	}

	.change {
		flex: none;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin-block: -8px;
		border-radius: var(--radius);
		color: var(--text-3);
	}

	.change:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 56px;
	}

	form {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}

	.hint {
		max-width: 720px;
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

	.ask {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.ask > :global(.same) {
		margin-top: 8px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
	}

	aside {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	aside h2 {
		font-size: 17px;
		line-height: 26px;
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	li {
		display: flex;
		gap: 14px;
	}

	li span {
		flex: none;
		width: 20px;
		color: var(--text-3);
		font-weight: 600;
	}

	@media (min-width: 1100px) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 320px;
			gap: 48px;
			align-items: start;
		}
	}

	@media (max-width: 700px) {
		.actions .button {
			flex: 1 1 auto;
		}
	}
</style>
