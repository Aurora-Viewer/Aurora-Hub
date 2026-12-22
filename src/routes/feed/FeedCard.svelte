<script lang="ts">
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconLike from '@tabler/icons-svelte/icons/heart';
	import IconLiked from '@tabler/icons-svelte/icons/heart-filled';
	import IconComment from '@tabler/icons-svelte/icons/message';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconPin from '@tabler/icons-svelte/icons/pin';
	import IconPinned from '@tabler/icons-svelte/icons/pin-filled';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import { enhance } from '$app/forms';
	import { feedAddress, postAddress } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import { KIND_ICONS } from '#lib/components/looks.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import type { FeedAnswer, FeedPlace, FeedPost, FeedRefused, Open } from '#lib/feed.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { act, actionOf, closed, focusOn, show, type Drafts } from './acting.ts';
	import FeedLine from './FeedLine.svelte';
	import WriteBox from './WriteBox.svelte';

	// One post of the wall: what it says, and its comments beside it.
	interface Props {
		post: FeedPost;
		place: FeedPlace;
		/** Whoever reads this can pin a post, and remove what others wrote. */
		lead: boolean;
		refused: FeedRefused | undefined;
		drafts: Drafts;
		now: Date;
		ondone: (answer: FeedAnswer) => void;
	}
	let { post, place, lead, refused, drafts, now, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.feed);

	const isOpen = (what: 'comment' | 'edit' | 'remove') =>
		place.open?.what === what && place.open.id === post.id;
	const editing = $derived(post.mine && isOpen('edit'));
	const asking = $derived((post.mine || lead) && isOpen('remove'));
	const open = (what: 'comment' | 'edit' | 'remove') => {
		const open: Open = { what, id: post.id };
		return feedAddress({ ...place, open });
	};
	/** Whoever writes a comment sees it, however many there are. */
	const withAll = $derived({
		...closed(place),
		all: [...place.all.filter((id) => id !== post.id), post.id]
	});
	const more = $derived(post.comments > post.shown.filter((one) => !one.removed).length);
	const AboutIcon = $derived(post.about && KIND_ICONS[post.about.kind]);

	/** Says it, then moves on to that button of this post. */
	const then = (what: 'comment' | 'edit' | 'remove' | 'undo' | 'pin') => (answer: FeedAnswer) => {
		ondone(answer);
		return focusOn(`${what}-${String(post.id)}`);
	};
	async function leave(what: 'comment' | 'edit' | 'remove') {
		await show(closed(place));
		await focusOn(`${what}-${String(post.id)}`);
	}
	/** As many names as one short line takes. */
	const NAMED = 3;
</script>

{#if post.removed}
	<div class="removed">
		<p id="removed-{post.id}">{t.removed}</p>
		<form method="POST" action={actionOf('undo', place)} use:enhance={act(then('remove'))}>
			<input type="hidden" name="what" value="post" />
			<input type="hidden" name="id" value={post.id} />
			<button id="undo-{post.id}" class="text-link" aria-describedby="removed-{post.id}">
				{i18n.t.comments.undo}
			</button>
		</form>
	</div>
{:else}
	<article id="post-{post.id}" tabindex="-1" aria-labelledby="by-{post.id}">
		<div class="post">
			<div class="head" class:crowded={lead && post.mine}>
				<Photo username={post.author} photo={post.photo} mine={post.mine} />
				<div class="by">
					<h2 id="by-{post.id}">{post.author ?? i18n.t.comments.deleted}</h2>
					<MetaLine>
						{#if post.role}<span>{i18n.t.roles[post.role]}</span>{/if}
						<time datetime={post.createdAt.toISOString()}>{i18n.t.ago(post.createdAt, now)}</time>
						{#if post.edited}<span>{i18n.t.comments.edited}</span>{/if}
						{#if post.pinned}
							<span class="pinned"><IconPinned size={16} aria-hidden="true" />{t.pinned}</span>
						{/if}
					</MetaLine>
				</div>
				{#if !editing && !asking && (post.mine || lead)}
					<div class="own">
						{#if lead}
							<form method="POST" action={actionOf('pin', place)} use:enhance={act(then('pin'))}>
								<input type="hidden" name="id" value={post.id} />
								<input type="hidden" name="wanted" value={post.pinned ? 'no' : 'yes'} />
								<button
									id="pin-{post.id}"
									title={post.pinned ? t.unpin : t.pin}
									aria-label={post.pinned ? t.unpin : t.pin}
								>
									{#if post.pinned}
										<IconPinned size={20} aria-hidden="true" />
									{:else}
										<IconPin size={20} aria-hidden="true" />
									{/if}
								</button>
							</form>
						{/if}
						{#if post.mine}
							<a
								id="edit-{post.id}"
								href={open('edit')}
								title={t.edit}
								aria-label={t.edit}
								data-sveltekit-reset="false"
								data-sveltekit-replacestate
							>
								<IconPencil size={20} aria-hidden="true" />
							</a>
						{/if}
						<a
							id="remove-{post.id}"
							href={open('remove')}
							title={t.remove}
							aria-label={t.remove}
							data-sveltekit-reset="false"
							data-sveltekit-replacestate
						>
							<IconTrash size={20} aria-hidden="true" />
						</a>
					</div>
				{/if}
			</div>

			<div class="says">
				{#if editing}
					<WriteBox
						id="change-{post.id}"
						action="edit"
						{place}
						on={post.id}
						text={post.typed}
						pictures={post.pictures}
						about={post.about ? String(post.about.id) : ''}
						label={t.edit}
						send={t.save}
						sending={t.saving}
						{refused}
						{drafts}
						ondone={then('edit')}
						oncancel={() => leave('edit')}
					/>
				{:else}
					{#if post.written.length > 0}<WrittenText text={post.written} />{/if}
					<Pictures pictures={post.pictures} />
					{#if post.about}
						<p class="about">
							<a href={postAddress(post.about)}>
								<AboutIcon size={20} aria-hidden="true" /><span>{post.about.title}</span>
							</a>
							<StatusLabel post={post.about} />
						</p>
					{/if}
				{/if}
				{#if asking}
					<Asking
						question={t.asks.post(post.comments)}
						yes={t.yes}
						action={actionOf('remove', place)}
						send={act(then('undo'), closed(place))}
						cancel={feedAddress(closed(place))}
						oncancel={() => void leave('remove')}
					>
						<input type="hidden" name="what" value="post" />
						<input type="hidden" name="id" value={post.id} />
					</Asking>
				{:else if !editing}
					<div class="likes">
						<form method="POST" action={actionOf('like', place)} use:enhance={act(ondone)}>
							<input type="hidden" name="id" value={post.id} />
							<input type="hidden" name="wanted" value={post.liked ? 'no' : 'yes'} />
							<button class="text-link" class:liked={post.liked} aria-pressed={post.liked}>
								{#if post.liked}
									<IconLiked size={20} aria-hidden="true" />
								{:else}
									<IconLike size={20} aria-hidden="true" />
								{/if}
								{t.like}
							</button>
						</form>
						{#if post.likes.length > NAMED}
							<details>
								<summary>
									{t.likes(post.likes.length)}<IconDown size={16} aria-hidden="true" />
								</summary>
								<p>{t.names(post.likes)}</p>
							</details>
						{:else if post.likes.length > 0}
							<p>{t.names(post.likes)}</p>
						{/if}
					</div>
				{/if}
			</div>
		</div>

		<div class="under">
			{#if post.shown.length > 0}
				<h3 class="read-out">{t.comments}</h3>
				<ol>
					{#each post.shown as comment (comment.id)}
						<li>
							<FeedLine {comment} {place} {lead} {refused} {drafts} {now} {ondone} />
						</li>
					{/each}
				</ol>
			{/if}
			{#if more || !isOpen('comment')}
				<div class="foot">
					{#if more}
						<a
							class="text-link"
							href={feedAddress({ ...place, all: withAll.all })}
							data-sveltekit-reset="false"
							data-sveltekit-replacestate
						>
							{t.all(post.comments)}
						</a>
					{/if}
					{#if !isOpen('comment')}
						<a
							class="text-link"
							id="comment-{post.id}"
							href={open('comment')}
							data-sveltekit-reset="false"
							data-sveltekit-replacestate
						>
							<IconComment size={20} aria-hidden="true" />{t.comment}
						</a>
					{/if}
				</div>
			{/if}
			{#if isOpen('comment')}
				<WriteBox
					id="write-{post.id}"
					action="comment"
					{place}
					on={post.id}
					label={t.comment}
					placeholder={t.commentExample}
					send={i18n.t.comments.send}
					sending={i18n.t.comments.sending}
					{refused}
					{drafts}
					after={withAll}
					ondone={then('comment')}
					oncancel={() => leave('comment')}
				/>
			{/if}
		</div>
	</article>
{/if}

<style>
	article {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		border-radius: var(--radius-card);
		background: var(--surface);
		scroll-margin-top: 16px;
	}

	article:focus {
		outline: none;
	}

	.post {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 24px;
	}

	.head {
		display: flex;
		align-items: flex-start;
		gap: 16px;
	}

	.by {
		flex: 1;
		min-width: 0;
	}

	h2 {
		font-size: 17px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.pinned {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--violet-text);
		font-weight: 600;
	}

	/* Targets of 44 px that do not push the text down. */
	.own {
		flex: none;
		display: flex;
		margin-block: -4px;
		margin-right: -10px;
	}

	.own :is(button, a) {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-3);
		cursor: pointer;
	}

	.own :is(button, a):hover {
		background: var(--surface-2);
		color: var(--text);
	}

	/* Under the name, beside the photo. */
	.says {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding-left: 56px;
	}

	.about {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		margin-block: -4px;
		font-size: 15px;
		line-height: 22px;
	}

	.about a {
		min-width: 0;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.likes {
		display: flex;
		align-items: flex-start;
		gap: 4px 12px;
		margin-block: -4px -12px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	/* Its heart starts where the text does. */
	.likes button {
		margin-left: -4px;
		color: var(--text-2);
		white-space: nowrap;
	}

	.likes button:hover,
	.likes .liked {
		color: var(--violet-text);
	}

	.likes > p,
	summary {
		min-height: 44px;
		padding-block: 11px;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 4px;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	details[open] > summary > :global(svg) {
		rotate: 180deg;
	}

	summary:hover {
		color: var(--text);
	}

	details p {
		padding-bottom: 12px;
	}

	.under {
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		padding: 24px;
		border-left: 1px solid var(--divider);
	}

	ol {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	li {
		display: flex;
		gap: 12px;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: 0 24px;
	}

	/* They start and end on the same lines as the rest. */
	.foot:last-child {
		margin-bottom: -10px;
	}

	.foot:first-child {
		margin-top: -10px;
	}

	.removed {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		padding: 8px 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
		color: var(--text-2);
	}

	@media (max-width: 900px) {
		article {
			grid-template-columns: minmax(0, 1fr);
		}

		.under {
			border-top: 1px solid var(--divider);
			border-left: 0;
		}
	}

	@media (max-width: 700px) {
		.post,
		.under {
			padding: 16px;
		}

		.says {
			padding-left: 0;
		}

		/* Three buttons leave no room for a name: it has the first line for itself. */
		.crowded {
			display: grid;
			grid-template-columns: 56px minmax(0, 1fr) auto;
			gap: 0;
		}

		.crowded .by {
			display: contents;
		}

		.crowded h2 {
			grid-column: 2 / -1;
		}

		.crowded .by > :global(div) {
			grid-area: 2 / 2;
		}

		.crowded .own {
			grid-area: 2 / 3;
		}

		.crowded > :global(:first-child) {
			grid-row: 1 / span 2;
		}

		.removed {
			padding-inline: 16px;
		}
	}
</style>
