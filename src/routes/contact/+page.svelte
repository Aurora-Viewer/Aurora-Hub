<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { beforeNavigate, goto, snapshot } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconPartnership from '@tabler/icons-svelte/icons/briefcase';
	import IconQuestion from '@tabler/icons-svelte/icons/help-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import IconPrivate from '@tabler/icons-svelte/icons/lock';
	import IconOther from '@tabler/icons-svelte/icons/message-dots';
	import IconPassword from '@tabler/icons-svelte/icons/shield-check';
	import IconAccount from '@tabler/icons-svelte/icons/user-circle';
	import IconHub from '@tabler/icons-svelte/icons/users';
	import { postingAddress, requestsAddress } from '#lib/address.ts';
	import { LONGEST_TITLE, MOST_PICTURES } from '#lib/board.ts';
	import NotYet from '#lib/components/NotYet.svelte';
	import { sayWhy } from '#lib/components/refused.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { MOST_OPEN, TOPICS, type Topic } from '#lib/requests.ts';
	import type { WritingBox, Written } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.contact);

	const ICONS: Record<Topic, typeof IconOther> = {
		question: IconQuestion,
		account: IconAccount,
		partnership: IconPartnership,
		other: IconOther
	};

	// Without JavaScript, what was typed comes back with the answer.
	let topic = $state(untrack(() => form?.topic ?? data.topic));
	let subject = $state(untrack(() => form?.subject ?? data.subject));
	let body = $state(untrack(() => form?.text ?? ''));
	let pictures = $state(0);

	type Refused = Exclude<ActionData, null>;
	let answer = $state<Refused | 'failed' | 'signed-out'>();
	let sending = $state(false);
	let sent = false;
	let whole = $state<HTMLFormElement>();
	let editor = $state<WritingBox>();

	const refused = $derived(typeof answer === 'string' ? undefined : (answer ?? form ?? undefined));
	const why = $derived(refused?.why);
	/** What is wrong with all of it, said above the button. */
	const error = $derived.by(() => {
		if (answer === 'signed-out') return t.signedOut;
		if (answer === 'failed') return i18n.t.comments.failed;
		if (!refused) return undefined;
		switch (refused.why) {
			case 'no-topic':
			case 'no-subject':
			case 'empty':
			case 'long':
				return undefined;
			case 'full':
				return `${t.full.title(MOST_OPEN)}. ${t.full.text}`;
			case 'pictures':
				return i18n.t.editor.tooManyPictures(MOST_PICTURES);
			default:
				return sayWhy(i18n.t, refused);
		}
	});

	/** Something is typed: what the server said is about the text of before. */
	function putRight() {
		if (!sending) answer = undefined;
	}

	/** Brings the person to what needs them. */
	async function show() {
		await tick();
		if (why === 'empty' || why === 'long') editor?.focus();
		else whole?.querySelector<HTMLElement>('[aria-invalid="true"], .wrong input')?.focus();
	}

	// What was typed comes back after a reload, without the pictures.
	snapshot({
		id: 'message',
		capture: () => ({ topic, subject, body }),
		restore: (kept) => {
			({ topic, subject, body } = kept);
			editor?.open(kept.body);
		}
	});
	beforeNavigate(({ cancel, type }) => {
		if (sent || (body.trim() === '' && pictures === 0)) return;
		// When the whole page closes, the browser asks by itself.
		if (type === 'leave' || !confirm(t.leave)) cancel();
	});
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet wrongLine(id: string, words: string)}
	<p {id} class="error" role="alert"><IconAlert size={20} aria-hidden="true" />{words}</p>
{/snippet}

{#if data.noRequests && form?.why !== 'read-only'}
	<NotYet title={i18n.t.maintenance.noRequests} />
{:else if data.full}
	<h1>{t.full.title(data.full)}</h1>
	<p class="full">{t.full.text}</p>
	<a class="button" href={requestsAddress()}>{t.full.see}</a>
{:else}
	<h1>{t.title}</h1>
	<div class="columns">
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
						// eslint-disable-next-line svelte/no-navigation-without-resolve -- the server gave it whole
						await goto(result.location, { state: { done: 'created' } });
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
			<fieldset
				class:wrong={why === 'no-topic'}
				aria-describedby={why === 'no-topic' ? 'topic-error' : undefined}
			>
				<legend>{t.about}</legend>
				{#each TOPICS as one (one)}
					{@const Icon = ICONS[one]}
					<label class="topic">
						<input class="read-out" type="radio" name="topic" value={one} bind:group={topic} />
						<Icon size={24} aria-hidden="true" />
						<span>
							<strong>{t.topics[one].name}</strong>
							<span>{t.topics[one].hint}</span>
						</span>
					</label>
				{/each}
				{#if why === 'no-topic'}{@render wrongLine('topic-error', t.noTopic)}{/if}
			</fieldset>

			<div class="field">
				<label for="subject">{t.subject}</label>
				<p id="subject-hint" class="hint">{t.subjectHint}</p>
				<input
					id="subject"
					name="subject"
					type="text"
					autocomplete="off"
					maxlength={LONGEST_TITLE}
					bind:value={subject}
					placeholder={t.subjectExample}
					readonly={sending}
					aria-invalid={why === 'no-subject'}
					aria-describedby={why === 'no-subject' ? 'subject-error subject-hint' : 'subject-hint'}
				/>
				{#if why === 'no-subject'}{@render wrongLine('subject-error', t.noSubject)}{/if}
			</div>

			<div class="field">
				<h2 id="body-title">{t.body}</h2>
				<p id="body-hint" class="hint">{t.bodyHint}</p>
				<Editor
					bind:this={editor}
					id="body"
					name="body"
					text={body}
					tall
					labelledby="body-title"
					describedby={why === 'empty' || why === 'long' ? 'body-error body-hint' : 'body-hint'}
					placeholder={t.bodyExample}
					invalid={why === 'empty' || why === 'long'}
					busy={sending}
					onchange={(written: Written) => {
						putRight();
						body = written.text;
						({ pictures } = written);
					}}
				/>
				{#if why === 'empty'}{@render wrongLine('body-error', t.noBody)}{/if}
				{#if refused?.why === 'long'}
					{@render wrongLine('body-error', sayWhy(i18n.t, refused))}
				{/if}
			</div>

			{#if error && !sending}{@render wrongLine('error', error)}{/if}
			<button class="button" aria-disabled={sending}>
				{#if sending}
					<IconLoader class="spin" size={20} aria-hidden="true" />{i18n.t.requests.sending}
				{:else}
					{t.send}
				{/if}
			</button>
			<p class="read-out" role="status">{sending ? i18n.t.requests.sending : ''}</p>
		</form>

		<aside aria-labelledby="good-title">
			<h2 id="good-title">{t.good.title}</h2>
			<ul>
				<li><IconPrivate size={20} aria-hidden="true" />{t.good.private}</li>
				<li><IconPassword size={20} aria-hidden="true" />{t.good.password}</li>
				<li>
					<IconHub size={20} aria-hidden="true" />
					<span>
						{t.good.hub}
						<a class="text-link" href={postingAddress({ title: subject.trim() })}>{t.good.post}</a>
					</span>
				</li>
			</ul>
		</aside>
	</div>
{/if}

<style>
	.full {
		max-width: 720px;
		margin-block: 12px 24px;
		color: var(--text-2);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 56px;
		margin-top: 32px;
	}

	form {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}

	fieldset {
		min-width: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 12px;
		padding: 0;
	}

	legend,
	.field h2,
	.field label {
		font-size: 19px;
		line-height: 28px;
		font-weight: 600;
	}

	.topic {
		position: relative;
		display: flex;
		gap: 14px;
		padding: 16px 18px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		cursor: pointer;
	}

	.topic > :global(svg) {
		margin-top: 1px;
		color: var(--text-2);
	}

	.topic > span {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.topic strong {
		font-weight: 600;
	}

	.topic span span {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		text-wrap: pretty;
	}

	.topic:hover {
		border-color: var(--border-hover);
	}

	.wrong .topic {
		border-color: var(--danger);
	}

	.topic:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
	}

	.topic:has(:checked) > :global(svg) {
		color: var(--violet-text);
	}

	.topic:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	fieldset .error {
		grid-column: 1 / -1;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.hint {
		max-width: 720px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	input[type='text'] {
		width: 100%;
		min-height: 52px;
		padding: 12px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	input[type='text']:hover {
		border-color: var(--border-hover);
	}

	input[type='text']:focus {
		border-color: var(--violet);
	}

	input[aria-invalid='true'] {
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

	form > .button {
		align-self: flex-start;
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

	ul {
		display: flex;
		flex-direction: column;
		gap: 16px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	li {
		display: flex;
		gap: 14px;
	}

	li > :global(svg) {
		margin-top: 2px;
		color: var(--text-3);
	}

	li span {
		display: flex;
		flex-direction: column;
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
		fieldset {
			grid-template-columns: minmax(0, 1fr);
		}

		form > .button,
		.full + .button {
			width: 100%;
		}
	}
</style>
