<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ResolvedPathname } from '$app/types';
	import type { PostRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import PostLine from './PostLine.svelte';

	// Posts in rows, with a line between them and "Show more" under them.
	interface Props {
		posts: PostRow[];
		/** The address of the same list, longer. Nothing when it is whole. */
		more: ResolvedPathname | undefined;
		/** At the right end of a row. It gets the post, and the id of its title. */
		end?: Snippet<[PostRow, string]>;
	}
	let { posts, more, end: atEnd }: Props = $props();
	const i18n = getI18n();
</script>

<ul>
	{#each posts as post (post.id)}
		<li>
			{#if atEnd}
				<PostLine {post}>
					{#snippet end(titleId: string)}{@render atEnd(post, titleId)}{/snippet}
				</PostLine>
			{:else}
				<PostLine {post} />
			{/if}
		</li>
	{/each}
</ul>
{#if more}
	<a class="button quiet" href={more} data-sveltekit-reset="false" data-sveltekit-replacestate>
		{i18n.t.board.showMore}
	</a>
{/if}

<style>
	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		margin-inline: -16px;
	}

	li {
		position: relative;
	}

	li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.button {
		margin-top: 24px;
	}
</style>
