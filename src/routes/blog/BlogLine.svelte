<script lang="ts">
	import { blogPostAddress } from '#lib/address.ts';
	import type { BlogRow } from '#lib/blog.ts';
	import { BLOG_LOOKS } from '#lib/components/looks.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { clockAt, TEAM_ZONE } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// One post of the list. The link covers the whole line.
	let { post, now }: { post: BlogRow; now: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const { icon: Icon, color } = $derived(BLOG_LOOKS[post.state]);
	const when = $derived.by(() => {
		if (post.state === 'draft') return t.changed(i18n.t.ago(post.at, now));
		return post.state === 'scheduled' ? t.at(post.at) : t.on(clockAt(post.at, TEAM_ZONE).day);
	});
</script>

<article>
	<div class="text">
		<h2 class:untitled={!post.title}>
			<a href={blogPostAddress(post.id)}>{post.title || t.untitled}</a>
		</h2>
		<MetaLine>
			<span>{t.kinds[post.kind]}</span>
			{#each post.languages as language (language)}<span>{t.languages[language]}</span>{/each}
		</MetaLine>
	</div>
	<p class="state" style:color><Icon size={18} aria-hidden="true" />{t.states[post.state]}</p>
	<time datetime={post.at.toISOString()}>{when}</time>
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 140px 270px;
		align-items: center;
		gap: 4px 24px;
		padding: 16px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface);
	}

	h2 {
		font-size: 17px;
		line-height: 26px;
		overflow-wrap: anywhere;
	}

	h2 a {
		color: var(--text);
	}

	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.untitled a {
		color: var(--text-2);
	}

	.state {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	time {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	@media (max-width: 900px) {
		article {
			display: flex;
			flex-wrap: wrap;
			gap: 4px 16px;
		}

		.text {
			flex-basis: 100%;
		}
	}

	@media (max-width: 700px) {
		article {
			padding-inline: 0;
		}

		article:hover {
			background: transparent;
		}
	}
</style>
