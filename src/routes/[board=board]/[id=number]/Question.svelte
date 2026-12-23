<script lang="ts">
	import { tick, untrack } from 'svelte';
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import IconComment from '@tabler/icons-svelte/icons/message';
	import { page } from '$app/state';
	import { signInFor } from '#lib/address.ts';
	import type { Answer, CommentRow, Kind } from '#lib/board.ts';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Reader } from '#lib/moderation.ts';
	import { isTeam } from '#lib/roles.ts';
	import CommentLine from './CommentLine.svelte';

	// A question from the team, with its answers (docs/SPEC.md, 5.8). It waits above the comments
	// until an answer helps, then it is one folded line among them.
	interface Props {
		post: { id: number; kind: Kind };
		question: CommentRow;
		/** It waits for an answer. */
		waiting?: boolean;
		/** Nobody for a visitor. */
		who: Reader | undefined;
		now: Date;
		ondone: (answer: Answer | undefined) => void;
	}
	let { post, question, waiting = false, who, now, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.questions);
	// Always the same one: Comments.svelte.
	const id = untrack(() => question.id);
	const answers = $derived(question.answers ?? []);
	const helped = $derived(answers.find((one) => one.helped));

	let answering = $state(false);
	let answered = $state(false);
	let button = $state<HTMLButtonElement>();
	async function close(done = false) {
		answering = false;
		answered = done;
		await tick();
		button?.focus();
	}

	/** Once an answer helps, the question folds and moves: the focus goes with it. */
	async function judged(answer: Answer | undefined) {
		ondone(answer);
		await tick();
		const place = `#comment-${String(id)} summary, #question-${String(id)} button`;
		document.querySelector<HTMLElement>(place)?.focus();
	}
</script>

{#snippet asked()}
	<CommentLine {post} comment={question} asked {who} {now} {ondone} />
{/snippet}
{#snippet given()}
	{#if answers.length > 0}
		<ol aria-label={t.answers(answers.length)}>
			{#each answers as answer (answer.id)}
				<li>
					<CommentLine
						{post}
						comment={answer}
						judge={isTeam(who?.role)}
						{who}
						{now}
						ondone={judged}
					/>
				</li>
			{/each}
		</ol>
	{/if}
{/snippet}

{#if waiting}
	<div class="waiting" id="question-{question.id}">
		{@render asked()}
		{#if answering}
			<CommentBox
				id="answer"
				action="?/comment"
				answerTo={question.id}
				label={t.label}
				focus
				send={t.answer}
				sending={i18n.t.comments.sending}
				oncancel={() => close()}
				ondone={(answer: Answer | undefined) => {
					ondone(answer);
					return close(true);
				}}
			/>
		{:else if !page.data.readOnly}
			{#if !answered}<p class="hint">{t.hint[post.kind]}</p>{/if}
			{#if who}
				<button bind:this={button} class="button quiet" onclick={() => (answering = true)}>
					<IconComment size={20} aria-hidden="true" />{t.answer}
				</button>
			{:else}
				<a class="button quiet" href={signInFor(post, 'comment')}>
					<IconComment size={20} aria-hidden="true" />{t.signIn}
				</a>
			{/if}
		{/if}
		<div role="status">
			{#if answered}
				<p class="answered"><IconCheck size={20} aria-hidden="true" />{t.answered}</p>
			{/if}
		</div>
		{@render given()}
	</div>
{:else if helped}
	<details>
		<summary>
			<IconHelp size={20} aria-hidden="true" />
			<span><strong>{t.title}</strong> · {t.answeredBy(helped.author)}</span>
			<IconChevron size={20} aria-hidden="true" />
		</summary>
		{@render asked()}
		{@render given()}
	</details>
{:else}
	{@render asked()}
	{@render given()}
{/if}

<style>
	.waiting {
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		padding: 4px 24px 20px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.waiting > :global(.whole:first-child) {
		padding-bottom: 0;
	}

	/* Under the words of the question, not under the photo. */
	.waiting > .hint,
	.waiting > .button,
	.waiting > [role='status'] {
		margin-left: 56px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}

	.answered {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.answered > :global(svg) {
		color: var(--success);
	}

	ol {
		width: 100%;
		padding-left: 56px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	summary {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 60px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary > :global(svg:first-child) {
		color: var(--violet-text);
	}

	summary > :global(svg:last-child) {
		margin-left: auto;
		transition: transform 0.12s;
	}

	details[open] > summary > :global(svg:last-child) {
		transform: rotate(180deg);
	}

	summary:hover {
		color: var(--text);
	}

	strong {
		font-weight: 600;
	}

	@media (max-width: 700px) {
		.waiting {
			padding: 0 16px 16px;
		}

		.waiting > .hint,
		.waiting > .button,
		.waiting > [role='status'] {
			margin-left: 0;
		}

		ol {
			padding-left: 16px;
		}
	}
</style>
