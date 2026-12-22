<script lang="ts">
	import type { Snippet } from 'svelte';
	import { postAddress } from '#lib/address.ts';
	import type { SimilarPost } from '#lib/board.ts';
	import ByAi from '#lib/components/ByAi.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// One post, and the question whether it is the same. The answers are given by who asks.
	let { post, children }: { post: SimilarPost; children: Snippet } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.posting);
</script>

<article class="same" aria-labelledby="same-{post.id}">
	<div class="text">
		<h3 id="same-{post.id}">
			<!-- In another tab, so that nothing typed here is lost. -->
			<a href={postAddress(post)} target="_blank">{post.title}</a>
		</h3>
		<MetaLine>
			<span>{i18n.t.post.vote[post.kind](post.votes)}</span>
			<StatusLabel {post} />
			{#if post.why}<ByAi />{/if}
		</MetaLine>
		<p class="excerpt">{post.excerpt}</p>
		<p class="why">{post.whyNot ?? post.why ?? t.shared(post.shared)}</p>
	</div>
	<div class="answers">{@render children()}</div>
</article>

<style>
	.same {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 24px;
	}

	h3 a {
		color: var(--text);
	}

	.excerpt,
	.why {
		max-width: 720px;
		font-size: 16px;
		line-height: 24px;
	}

	.excerpt {
		margin-top: 12px;
		color: var(--text-2);
	}

	.why {
		margin-top: 8px;
		color: var(--text-3);
		font-size: 15px;
	}

	.answers {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 12px;
		padding: 24px;
		border-left: 1px solid var(--divider);
	}

	.answers :global(.button) {
		width: 100%;
	}

	@media (max-width: 800px) {
		.same {
			grid-template-columns: minmax(0, 1fr);
		}

		.text,
		.answers {
			padding: 20px 16px;
		}

		.answers {
			border-top: 1px solid var(--divider);
			border-left: 0;
		}
	}
</style>
