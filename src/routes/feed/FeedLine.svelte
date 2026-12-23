<script lang="ts">
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import { enhance } from '$app/forms';
	import { feedAddress } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Photo from '#lib/components/Photo.svelte';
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
	<p id="removed-comment-{comment.id}" class="removed">{i18n.t.comments.removed}</p>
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
{:else}
	<Photo username={comment.author} photo={comment.photo} mine={comment.mine} />
	<div class="text">
		<div class="head">
			<div class="by">
				<strong>{comment.author ?? i18n.t.comments.deleted}</strong>
				<MetaLine>
					<time datetime={comment.createdAt.toISOString()}>
						{i18n.t.ago(comment.createdAt, now)}
					</time>
					{#if comment.edited}<span>{i18n.t.comments.edited}</span>{/if}
				</MetaLine>
			</div>
			{#if !editing && !asking && (comment.mine || lead)}
				<div class="own">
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
				</div>
			{/if}
		</div>
		{#if editing}
			<div class="edit">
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
			</div>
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
	</div>
{/if}

<style>
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.by {
		min-width: 0;
		font-size: 15px;
		line-height: 22px;
	}

	strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	/* Targets of 44 px that do not push the text down. */
	.own {
		flex: none;
		display: flex;
		margin-top: -4px;
		margin-right: -10px;
	}

	.own a {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		color: var(--text-3);
	}

	.own a:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.text > :global(.written) {
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	.edit {
		margin-top: 8px;
	}

	.removed {
		align-self: center;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	/* Under the photo too: the toolbar and the buttons need the width. */
	@media (max-width: 700px) {
		.edit {
			margin-left: -52px;
		}
	}
</style>
