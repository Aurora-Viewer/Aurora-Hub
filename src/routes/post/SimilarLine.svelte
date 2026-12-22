<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import { postAddress } from '#lib/address.ts';
	import type { SimilarPost } from '#lib/board.ts';
	import ByAi from '#lib/components/ByAi.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import VoteBox from '#lib/components/VoteBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// A post that may say the same thing, with its vote: that is all there is to do when it does.
	let { post }: { post: SimilarPost } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.posting);
	const titleId = $derived(`similar-${String(post.id)}`);
</script>

<article aria-labelledby={titleId}>
	<VoteBox {post} describedby={titleId} />
	<div class="text">
		<h3 id={titleId}><a href={postAddress(post)}>{post.title}</a></h3>
		<MetaLine>
			<span>{post.very ? t.very : t.maybe}</span>
			<StatusLabel {post} />
			{#if post.why}<ByAi />{/if}
		</MetaLine>
		{#if post.voted}
			<p class="counted"><IconCheck size={20} aria-hidden="true" />{t.counted}</p>
		{:else}
			<p>{post.whyNot ?? post.why ?? t.shared(post.shared)}</p>
		{/if}
	</div>
</article>

<style>
	article {
		display: flex;
		align-items: flex-start;
		gap: 20px;
		padding: 18px 16px 20px;
	}

	article > :global(.vote) {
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

	p {
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	.counted {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--text);
		font-size: 15px;
		font-weight: 600;
	}

	.counted > :global(svg) {
		margin-top: 2px;
		color: var(--success);
	}

	@media (max-width: 700px) {
		article {
			gap: 14px;
			padding-block: 16px;
		}

		article > :global(.vote) {
			margin-top: 4px;
		}

		h3 {
			font-size: 17px;
			line-height: 24px;
		}
	}
</style>
