<script lang="ts">
	import { resolve } from '$app/paths';
	import { boardOf, type PostRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import MetaLine from './MetaLine.svelte';
	import StatusLabel from './StatusLabel.svelte';
	import VoteBox from './VoteBox.svelte';

	let { post }: { post: PostRow } = $props();
	const i18n = getI18n();
	const titleId = $derived(`post-${String(post.id)}`);
</script>

<article aria-labelledby={titleId}>
	<VoteBox kind={post.kind} votes={post.votes} describedby={titleId} />
	<div class="text">
		<h3 id={titleId}>
			<!-- The link covers the whole row; the vote box stays above it. -->
			<a href={resolve('/[board=board]/[id=number]', { board: boardOf(post.kind), id: post.id })}>
				{post.title}
			</a>
		</h3>
		<MetaLine>
			<span class="number">#{post.id}</span>
			<span>{i18n.t.post.comments(post.comments)}</span>
			<StatusLabel {post} />
		</MetaLine>
		<p class="excerpt">{post.excerpt}</p>
	</div>
</article>

<style>
	article {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: 20px;
		padding: 18px 16px 20px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface);
	}

	article > :global(a) {
		z-index: 1;
		margin-top: 7px;
	}

	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	h3 a {
		color: var(--text);
	}

	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-card);
	}

	article:hover h3 a {
		text-decoration: underline;
	}

	h3 a:focus-visible {
		outline: none;
	}

	h3 a:focus-visible::after {
		outline: 3px solid var(--focus);
		outline-offset: -3px;
	}

	.excerpt {
		max-width: 720px;
		margin-top: 4px;
		overflow: hidden;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 700px) {
		article {
			gap: 14px;
			padding-block: 16px;
		}

		article > :global(a) {
			margin-top: 4px;
		}

		h3 {
			font-size: 17px;
			line-height: 24px;
		}

		.number {
			display: none;
		}
	}
</style>
