<script lang="ts">
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import { enhance } from '$app/forms';
	import { feedAddress } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import Bubble from '#lib/components/Bubble.svelte';
	import FoldedBubble from '#lib/components/FoldedBubble.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import type { FeedAnswer, FeedComment, FeedPlace, FeedRefused } from '#lib/feed.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { act, actionOf, closed, focusOn, show, type Drafts } from './acting.ts';
	import WriteBox from './WriteBox.svelte';

	// One comment under a post of the wall.
	interface Props {
		comment: FeedComment;
		place: FeedPlace;
		/** Whoever reads this can remove what others wrote. */
		lead: boolean;
		refused: FeedRefused | undefined;
		drafts: Drafts;
		now: Date;
		ondone: (answer: FeedAnswer) => void;
	}
	let { comment, place, lead, refused, drafts, now, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.feed);

	const isOpen = (what: 'edit-comment' | 'remove-comment') =>
		place.open?.what === what && place.open.id === comment.id;
	const editing = $derived(comment.mine && isOpen('edit-comment'));
	const asking = $derived((comment.mine || lead) && isOpen('remove-comment'));

	/** Says it, then moves on to that button of this comment. */
	const then = (what: 'edit' | 'remove' | 'undo') => (answer: FeedAnswer) => {
		ondone(answer);
		return focusOn(`${what}-comment-${String(comment.id)}`);
	};
	async function leave(what: 'edit' | 'remove') {
		await show(closed(place));
		await focusOn(`${what}-comment-${String(comment.id)}`);
	}
</script>

{#if comment.removed}
	<FoldedBubble onCard>
		<p id="removed-comment-{comment.id}">{i18n.t.comments.removed}</p>
		<form method="POST" action={actionOf('undo', place)} use:enhance={act(then('remove'))}>
			<input type="hidden" name="what" value="comment" />
			<input type="hidden" name="id" value={comment.id} />
			<button
				id="undo-comment-{comment.id}"
				class="text-link"
				aria-describedby="removed-comment-{comment.id}"
			>
				{i18n.t.comments.undo}
			</button>
		</form>
	</FoldedBubble>
{:else}
	<Bubble
		username={comment.author}
		photo={comment.photo}
		mine={comment.mine}
		name={comment.author ?? i18n.t.comments.deleted}
		at={comment.createdAt}
		{now}
		facts={[comment.edited && i18n.t.comments.edited]}
		own={!editing && !asking && (comment.mine || lead) ? own : undefined}
		onCard
	>
		{#if editing}
			<WriteBox
				id="change-comment-{comment.id}"
				action="editComment"
				{place}
				on={comment.id}
				text={comment.typed}
				label={i18n.t.comments.edit}
				send={t.save}
				sending={t.saving}
				{refused}
				{drafts}
				ondone={then('edit')}
				oncancel={() => leave('edit')}
			/>
		{:else}
			<WrittenText text={comment.written} />
		{/if}
		{#if asking}
			<Asking
				question={t.asks.comment}
				yes={t.yes}
				action={actionOf('remove', place)}
				send={act(then('undo'), closed(place))}
				cancel={feedAddress(closed(place))}
				oncancel={() => void leave('remove')}
			>
				<input type="hidden" name="what" value="comment" />
				<input type="hidden" name="id" value={comment.id} />
			</Asking>
		{/if}
	</Bubble>
{/if}

{#snippet own()}
	{#if comment.mine}
		<a
			id="edit-comment-{comment.id}"
			href={feedAddress({ ...place, open: { what: 'edit-comment', id: comment.id } })}
			title={i18n.t.comments.edit}
			aria-label={i18n.t.comments.edit}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			<IconPencil size={20} aria-hidden="true" />
		</a>
	{/if}
	<a
		id="remove-comment-{comment.id}"
		href={feedAddress({ ...place, open: { what: 'remove-comment', id: comment.id } })}
		title={t.removeComment}
		aria-label={t.removeComment}
		data-sveltekit-reset="false"
		data-sveltekit-replacestate
	>
		<IconTrash size={20} aria-hidden="true" />
	</a>
{/snippet}
