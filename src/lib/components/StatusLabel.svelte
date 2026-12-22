<script lang="ts">
	import type { PostRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LOOKS } from './looks.ts';

	interface Props {
		post: Pick<PostRow, 'kind' | 'status' | 'releasedIn'>;
		/** Other words, where the status is a step to choose. */
		label?: string;
	}
	let { post, label }: Props = $props();
	const i18n = getI18n();
	const look = $derived(LOOKS[post.status]);
	const Icon = $derived(look.icon);
</script>

<span style:color={look.color}>
	<Icon size={16} aria-hidden="true" />{label ??
		i18n.t.status(post.kind, post.status, post.releasedIn)}
</span>

<style>
	span {
		display: inline-flex;
		align-items: flex-start;
		gap: 6px;
		font-weight: 600;
	}

	/* In the middle of the first line, when there are two. */
	span > :global(svg) {
		margin-top: calc((1lh - 16px) / 2);
	}
</style>
