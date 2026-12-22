<script lang="ts">
	import type { PictureRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Block } from '#lib/writing/written.ts';
	import Pictures from './Pictures.svelte';
	import WrittenText from './WrittenText.svelte';

	// Everything someone wrote in a post, under its title.
	interface Props {
		post: {
			written: Block[];
			steps: Block[];
			why: Block[];
			viewer: string | null;
			pictures: PictureRow[];
		};
	}
	let { post }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
</script>

<WrittenText text={post.written} />
<Pictures pictures={post.pictures} />
{#if post.steps.length > 0}
	<h3>{t.steps}</h3>
	<WrittenText text={post.steps} />
{/if}
{#if post.why.length > 0}
	<h3>{t.why}</h3>
	<WrittenText text={post.why} />
{/if}
{#if post.viewer}
	<p>{t.viewer} {post.viewer}</p>
{/if}

<style>
	h3 {
		margin-top: 16px;
	}

	p {
		max-width: 720px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}
</style>
