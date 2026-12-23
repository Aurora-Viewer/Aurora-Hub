<script lang="ts">
	import { resolve } from '$app/paths';
	import type { BlogKind } from '#lib/blog.ts';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { daysIn } from '#lib/i18n/days.ts';
	import type { Locale } from '#lib/i18n/index.ts';
	import type { ArticleBlock } from '#lib/writing/written.ts';

	// How a post reads, with the words the site puts around it, in the language of the post.
	interface Props {
		language: Locale;
		title: string;
		written: ArticleBlock[];
		around: { by: string; team: string; free: string } & Record<BlogKind, string>;
		kind: BlogKind;
		day: string;
		/** None for the whole team. */
		author: string | undefined;
		cover: string;
		coverSays: string;
		tags: string[];
		free: boolean;
	}
	let { language, title, written, around, kind, day, author, cover, coverSays, tags, free }: Props =
		$props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
</script>

<article lang={language}>
	<p class="meta">{around[kind]} · {daysIn(language).full(day)}</p>
	<h3 class="title">{title || t.untitled}</h3>
	<p class="meta">{around.by}{author ?? around.team}</p>
	{#if cover}
		<img
			src={resolve('/pictures/[id=uuid]/[size=size]', { id: cover, size: 'large' })}
			alt={coverSays}
		/>
	{/if}
	{#if written.length > 0}
		<WrittenText text={written} article />
	{:else}
		<p class="meta">{t.preview.empty}</p>
	{/if}
	{#if tags.length > 0}<p class="tags">{tags.join(' · ')}</p>{/if}
	{#if free}<p class="free">{around.free}</p>{/if}
</article>

<style>
	article {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.meta,
	.tags {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.title {
		margin-block: -8px;
		font-size: clamp(26px, 3vw, 36px);
		line-height: 1.22;
		font-weight: 700;
		letter-spacing: -0.02em;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	img {
		width: 100%;
		height: auto;
		border-radius: var(--radius-card);
	}

	.free {
		padding-top: 16px;
		border-top: 1px solid var(--divider);
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}
</style>
