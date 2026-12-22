<script lang="ts">
	import type { Snippet } from 'svelte';
	import { postAddress } from '#lib/address.ts';
	import type { PostRow } from '#lib/board.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// One of two posts put side by side, with what would become of it.
	interface Props {
		post: PostRow;
		label: string;
		/** More facts about it. */
		children: Snippet;
	}
	let { post, label, children }: Props = $props();
	const i18n = getI18n();
</script>

<article aria-labelledby="post-{post.id}">
	<p class="label">{label}</p>
	<h2 id="post-{post.id}"><a href={postAddress(post)}>{post.title}</a></h2>
	<MetaLine>
		<span>#{post.id}</span>
		<span>{i18n.t.post.vote[post.kind](post.votes)}</span>
		<span>{i18n.t.post.comments(post.comments)}</span>
		<StatusLabel {post} />
		{@render children()}
	</MetaLine>
	<p class="excerpt">{post.excerpt}</p>
</article>

<style>
	article {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.label {
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		font-weight: 600;
	}

	h2 {
		font-size: 19px;
		line-height: 28px;
	}

	a {
		color: var(--text);
	}

	.excerpt {
		margin-top: 12px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}
</style>
