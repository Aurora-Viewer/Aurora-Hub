<script lang="ts">
	import { resolve } from '$app/paths';
	import { entryAddress } from '#lib/address.ts';
	import type { ArticleBlock, Inline } from '#lib/writing/written.ts';
	import '#lib/writing/written.css';

	// What someone wrote. Each part is drawn here: nothing they typed ever becomes HTML.
	interface Props {
		text: ArticleBlock[];
		/** The team wrote it for the site: a link needs no warning. */
		article?: boolean;
	}
	let { text, article = false }: Props = $props();
</script>

{#snippet line(inside: Inline[])}
	{#each inside as one, index (index)}
		{#if one.kind === 'text'}{one.text}{:else if one.kind === 'break'}<br
			/>{:else if one.kind === 'code'}<code>{one.text}</code>{:else if one.kind === 'bold'}<strong>
				{@render line(one.inside)}
			</strong>{:else if one.kind === 'italic'}<em>
				{@render line(one.inside)}
			</em>{:else if one.kind === 'strike'}<s>
				{@render line(one.inside)}
			</s>{:else if one.kind === 'entry'}<a href={entryAddress(one.number)}>
				{one.text}
			</a>{:else}<!-- eslint-disable svelte/no-navigation-without-resolve -- it leaves the hub --><a
				href={one.address}
				target="_blank"
				rel={article ? 'noopener' : 'nofollow ugc noopener'}
			>
				{@render line(one.inside)}
			</a>{#if one.site && !article}<span class="site">
					{` (${one.site})`}
				</span>{/if}<!-- eslint-enable svelte/no-navigation-without-resolve -->{/if}
	{/each}
{/snippet}

{#snippet blocks(list: ArticleBlock[])}
	{#each list as block, index (index)}
		{#if block.kind === 'paragraph'}
			<p>{@render line(block.inside)}</p>
		{:else if block.kind === 'heading'}
			<!-- Under the title of the article. -->
			{#if block.level === 1}
				<h2 aria-level="3">{@render line(block.inside)}</h2>
			{:else}
				<h3 aria-level="4">{@render line(block.inside)}</h3>
			{/if}
		{:else if block.kind === 'picture'}
			<figure>
				<img
					src={resolve('/pictures/[id=uuid]/[size=size]', { id: block.id, size: 'large' })}
					alt={block.says}
				/>
			</figure>
		{:else if block.kind === 'code'}
			<pre><code>{block.text}</code></pre>
		{:else if block.kind === 'quote'}
			<blockquote>{@render blocks(block.inside)}</blockquote>
		{:else if block.from === undefined}
			<ul>
				{#each block.items as item, place (place)}<li>{@render blocks(item)}</li>{/each}
			</ul>
		{:else}
			<ol start={block.from}>
				{#each block.items as item, place (place)}<li>{@render blocks(item)}</li>{/each}
			</ol>
		{/if}
	{/each}
{/snippet}

<div class="written">{@render blocks(text)}</div>

<style>
	div {
		max-width: 720px;
	}

	.site {
		color: var(--text-3);
		font-size: 0.9em;
	}
</style>
