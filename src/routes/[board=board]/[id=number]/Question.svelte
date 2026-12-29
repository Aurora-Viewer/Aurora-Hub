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
						answer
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
	<div class="card waiting" id="question-{question.id}">
		{@render asked()}
		{@render given()}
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
	</div>
{:else if helped}
	<details class="card">
		<summary>
			<IconHelp size={20} aria-hidden="true" />
			<span><strong>{t.title}</strong> · {t.answeredBy(helped.author)}</span>
			<IconChevron size={20} aria-hidden="true" />
		</summary>
		<div class="inside">
			{@render asked()}
			{@render given()}
		</div>
	</details>
{:else}
	<div class="card">
		{@render asked()}
		{@render given()}
	</div>
{/if}

<style>
	.card {
		width: 100%;
		padding: 24px 28px 28px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	div.card,
	.inside {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 24px;
	}

	.card > :global(*),
	.inside > :global(*) {
		max-width: 100%;
	}

	.waiting {
		border: 1px solid var(--violet-line);
		background: var(--violet-faint);
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}

	[role='status']:empty {
		display: none;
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
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
	}

	details.card {
		padding-block: 8px;
	}

	.inside {
		padding-block: 16px 20px;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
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
		.card {
			padding: 18px 18px 20px;
		}

		details.card {
			padding-block: 6px;
		}
	}
</style>
