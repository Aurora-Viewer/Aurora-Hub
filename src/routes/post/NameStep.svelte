<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconNext from '@tabler/icons-svelte/icons/arrow-right';
	import IconSparkles from '@tabler/icons-svelte/icons/sparkles';
	import { contactAddress, postAddress, postingAddress } from '#lib/address.ts';
	import { KINDS, LONGEST_TITLE, type Kind } from '#lib/board.ts';
	import { KIND_ICONS } from '#lib/components/looks.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageData } from './$types';
	import SamePost from './SamePost.svelte';
	import SimilarLine from './SimilarLine.svelte';

	// The first step: the title, and the posts that look like it.
	let { data }: { data: Pick<PageData, 'posting' | 'similar' | 'asked' | 'untitled' | 'look'> } =
		$props();
	const i18n = getI18n();
	const t = $derived(i18n.t.posting);

	// What the person sees. The address follows it, not the other way round: a slow answer never
	// takes back the letters typed meanwhile.
	let title = $state(untrack(() => data.posting.title));
	let kind = $state<Kind>(untrack(() => data.posting.kind));
	let missing = $state(false);
	const untitled = $derived((missing || data.untitled) && title.trim() === '');
	const nextWords = $derived.by(() => {
		if (data.similar.length === 0) return t.next;
		return data.similar.some((one) => one.voted) ? t.anyway : t.noneOfThese;
	});

	let field: HTMLTextAreaElement;
	let askTitle = $state<HTMLHeadingElement>();
	let waiting: ReturnType<typeof setTimeout> | undefined;

	const address = (step: 1 | 2) =>
		postingAddress({ ...data.posting, kind, title: title.trim(), step });
	function look() {
		clearTimeout(waiting);
		void goto(address(1), { replace: true, reset: false });
	}
	async function next() {
		clearTimeout(waiting);
		missing = !title.trim();
		if (missing) {
			field.focus();
			return;
		}
		// Enter came before the address had the title: Back has to find it there.
		if (title.trim() !== data.posting.title || kind !== data.posting.kind)
			await goto(address(1), { replace: true, reset: false });
		await goto(address(2));
		askTitle?.focus();
	}

	onMount(() => {
		// It was typed before the page was ready.
		if (title !== data.posting.title) look();
		// Whoever leaves for another page is not brought back here.
		return () => clearTimeout(waiting);
	});

	/** The AI takes a few seconds: it looks once the person stopped typing, and adds what it found. */
	let looking = $state(false);
	// Values of their own: the bell gives the page its data again, and it would look again each time.
	const looks = $derived(data.look);
	const asked = $derived(data.posting.kind);
	const said = $derived(data.posting.title);
	$effect(() => {
		if (!looks) return;
		const body = new FormData();
		body.set('kind', asked);
		body.set('title', said);
		const stop = new AbortController();
		const look = async () => {
			looking = true;
			try {
				const answer = await fetch('/post/same', { method: 'POST', body, signal: stop.signal });
				if (answer.ok && ((await answer.json()) as { more: boolean }).more) await refreshAll();
			} catch {
				// The words found what they could.
			}
			if (!stop.signal.aborted) looking = false;
		};
		const wait = setTimeout(() => void look(), 900);
		return () => {
			clearTimeout(wait);
			stop.abort();
			looking = false;
		};
	});

	/** Takes what the address says, after Back or Forward. */
	export function read() {
		clearTimeout(waiting);
		title = data.posting.title;
		kind = data.posting.kind;
	}
	export function focus() {
		field.focus();
	}
</script>

<!-- Without JavaScript, "Next" sends the same address. -->
<form
	id="name-step"
	method="GET"
	onsubmit={(event) => {
		event.preventDefault();
		void next();
	}}
>
	<div class="top">
		<fieldset>
			<legend class="read-out">{t.kind}</legend>
			{#each KINDS as one (one)}
				{@const Icon = KIND_ICONS[one]}
				<label class="kind">
					<input
						class="read-out"
						type="radio"
						name="kind"
						value={one}
						bind:group={kind}
						onchange={look}
					/>
					<Icon size={20} aria-hidden="true" />{t.kinds[one]}
				</label>
			{/each}
		</fieldset>
		<a class="text-link" href={contactAddress({ subject: title.trim() })}>
			{i18n.t.contact.elsewhere}
		</a>
	</div>

	<h1><label for="title">{t.name}</label></h1>
	<p id="title-hint" class="hint">{t.nameHint}</p>
	<!-- One line, that wraps on a phone. -->
	<textarea
		bind:this={field}
		bind:value={title}
		class="title"
		id="title"
		name="title"
		rows="1"
		autocomplete="off"
		maxlength={LONGEST_TITLE}
		placeholder={t.nameExample[kind]}
		aria-invalid={untitled}
		aria-describedby={untitled ? 'title-error title-hint' : 'title-hint'}
		oninput={() => {
			clearTimeout(waiting);
			waiting = setTimeout(look, 300);
		}}
		onkeydown={(event) => {
			if (event.key !== 'Enter' || event.isComposing) return;
			event.preventDefault();
			field.form?.requestSubmit();
		}}></textarea>
	{#if untitled}
		<p id="title-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{t.nameEmpty}
		</p>
	{/if}
	{#if data.posting.test}<input type="hidden" name="test" value={data.posting.test} />{/if}
	{#if data.posting.not.length > 0}
		<input type="hidden" name="not" value={data.posting.not.join('.')} />
	{/if}
</form>

{#if data.asked}
	{@const asked = data.asked}
	<section aria-labelledby="ask-title">
		<h2 bind:this={askTitle} id="ask-title" tabindex="-1">{t.ask}</h2>
		<SamePost post={asked}>
			<form method="POST" action="{postAddress(asked)}?/vote">
				<input type="hidden" name="wanted" value="yes" />
				<button class="button">{t.yes}</button>
			</form>
			<a
				class="button quiet"
				href={postingAddress({ ...data.posting, not: [...data.posting.not, asked.id] })}
			>
				{t.no}
			</a>
		</SamePost>
	</section>
{:else}
	{#if data.similar.length > 0}
		<section aria-labelledby="similar-title">
			<h2 id="similar-title">{t.similar}</h2>
			<p class="hint">{t.similarHint[data.posting.kind]}</p>
			<ul>
				{#each data.similar as post (post.id)}
					<li><SimilarLine {post} /></li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if looking}
		<p class="looking"><IconSparkles size={20} aria-hidden="true" />{t.looking}</p>
	{/if}
	<button class="button next" form="name-step" name="step" value="2">
		{nextWords}<IconNext size={20} aria-hidden="true" />
	</button>
{/if}
<p class="read-out" role="status">
	{!data.asked && data.similar.length > 0 ? t.similarFound(data.similar.length) : ''}
</p>

<style>
	#name-step {
		display: flex;
		flex-direction: column;
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 24px;
		margin-bottom: 32px;
	}

	/* Quieter than the two that are chosen here. */
	.top .text-link {
		color: var(--text-2);
	}

	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		margin: 0;
		padding: 4px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	.kind {
		position: relative;
		flex: 1 1 auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 44px;
		padding-inline: 18px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
	}

	.kind:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.kind:has(:checked) {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.kind:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.hint {
		margin-top: 8px;
		color: var(--text-2);
	}

	.title {
		display: block;
		width: 100%;
		min-height: 64px;
		margin-top: 24px;
		padding: 16px 20px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 20px;
		line-height: 30px;
		font-weight: 500;
		resize: none;
		field-sizing: content;
	}

	.title:focus {
		border-color: var(--violet);
	}

	.title[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.title::placeholder {
		color: var(--text-3);
		font-weight: 400;
		opacity: 1;
	}

	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-top: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	section {
		margin-top: 40px;
	}

	h2:focus-visible {
		outline: none;
	}

	section > :global(.same) {
		margin-top: 16px;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		margin: 12px -16px 0;
	}

	li {
		position: relative;
	}

	li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.next {
		margin-top: 32px;
	}

	.looking {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 24px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.looking > :global(svg) {
		flex: none;
		color: var(--violet-text);
	}

	@media (max-width: 700px) {
		fieldset {
			flex: 1 1 100%;
		}

		.kind {
			padding-inline: 12px;
		}

		.next {
			width: 100%;
		}
	}
</style>
