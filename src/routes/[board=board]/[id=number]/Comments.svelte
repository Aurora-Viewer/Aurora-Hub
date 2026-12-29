<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconComment from '@tabler/icons-svelte/icons/message';
	import { postAddress, readsEnglish, signInFor } from '#lib/address.ts';
	import {
		MORE_COMMENTS,
		MOST_COMMENTS,
		readCommentsShown,
		type Answer,
		type Done,
		type Kind
	} from '#lib/board.ts';
	import { page } from '$app/state';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { ActionData, PageData } from './$types';
	import CommentLine from './CommentLine.svelte';
	import Question from './Question.svelte';

	interface Props {
		post: { id: number; kind: Kind; comments: number };
		data: Pick<PageData, 'comments' | 'now' | 'person' | 'readOnly'>;
		form: ActionData;
		done: Done | undefined;
		ondone: (answer: Answer | undefined) => void;
	}
	let { post, data, form, done, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.comments);

	const shown = $derived(readCommentsShown(page.url.searchParams));
	const { pinned } = $derived(data.comments);
	const rows = $derived(data.comments.rows.toReversed());
	const older = $derived(data.comments.older && shown < MOST_COMMENTS);
	const gone = $derived(form?.why === 'gone');
	const refused = $derived(form?.text === undefined ? undefined : form);
	/** Whoever was writing when the hub became read-only keeps their words. */
	let writing = $state<number>();
	const keeps = $derived(
		writing === post.id || refused?.why === 'read-only' || refused?.why === 'blocked'
	);
	const said = $derived.by(() => {
		const { did } = i18n.t.hiding;
		if (done === 'saved') return t.saved;
		if (done === 'helped') return i18n.t.questions.helped;
		return done && done in did ? did[done as keyof typeof did] : '';
	});
</script>

<section aria-labelledby="comments-title">
	<h2 id="comments-title">
		{t.title}
		{#if post.comments > 0}<span>{post.comments}</span>{/if}
	</h2>

	{#if gone}
		<p class="gone" role="alert"><IconAlert size={20} aria-hidden="true" />{t.gone}</p>
	{/if}
	{#if pinned}
		{#key pinned.id}
			<Question {post} question={pinned} waiting who={data.person} now={data.now} {ondone} />
		{/key}
	{/if}
	{#if data.readOnly && !keeps}
		<!-- The line on top of the page says why. -->
	{:else if data.person}
		<div class="add" oninput={() => (writing = post.id)}>
			<h3 id="add-title" class="read-out">{t.add}</h3>
			<CommentBox
				id="comment"
				action="?/comment"
				labelledby="add-title"
				placeholder={t.hint[post.kind]}
				send={t.send}
				sending={t.sending}
				calm
				{refused}
				{ondone}
			/>
			<div role="status">
				{#if done === 'posted'}
					<p class="posted"><IconCheck size={20} aria-hidden="true" />{t.posted}</p>
				{/if}
			</div>
		</div>
	{:else}
		<a class="button quiet" href={signInFor(post, 'comment')}>
			<IconComment size={20} aria-hidden="true" />{t.signIn}
		</a>
	{/if}
	<!-- Who sees the line sees that it changed. -->
	<p class="read-out" role="status">{said}</p>

	{#if rows.length > 0}
		<ol>
			{#each rows as comment (comment.id)}
				<li id="comment-{comment.id}">
					{#if comment.answers}
						<Question {post} question={comment} who={data.person} now={data.now} {ondone} />
					{:else}
						<CommentLine {post} {comment} who={data.person} now={data.now} {ondone} />
					{/if}
				</li>
			{/each}
		</ol>
	{:else if !pinned}
		<p class="none">{t.none}</p>
	{/if}
	{#if older}
		<a
			class="text-link"
			href={postAddress(
				post,
				shown + MORE_COMMENTS,
				undefined,
				readsEnglish(page.url.searchParams)
			)}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{t.older}
		</a>
	{/if}
</section>

<style>
	section {
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 24px;
	}

	h2 {
		font-size: 26px;
		line-height: 34px;
		font-weight: 700;
	}

	h2 span {
		margin-left: 6px;
		color: var(--text-3);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}

	ol {
		width: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	.none {
		color: var(--text-2);
	}

	.gone,
	.posted {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.gone {
		color: var(--danger);
	}

	.add {
		width: 100%;
	}

	.posted {
		margin-top: 12px;
	}

	.posted > :global(svg) {
		color: var(--success);
	}
</style>
