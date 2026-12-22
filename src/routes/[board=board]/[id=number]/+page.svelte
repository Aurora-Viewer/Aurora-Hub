<script lang="ts">
	import { resolve } from '$app/paths';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import VoteBox from '#lib/components/VoteBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const paragraphs = $derived(data.post.body.split(/\n{2,}/));
</script>

<svelte:head>
	<title>{data.post.title} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={resolve('/[board=board]', { board: data.board })}>
	<IconBack size={20} aria-hidden="true" />{i18n.t.post.back[data.post.kind]}
</a>

<article>
	<VoteBox kind={data.post.kind} votes={data.post.votes} describedby="post-title" />
	<div class="text">
		<h1 id="post-title">{data.post.title}</h1>
		<MetaLine>
			<span>#{data.post.id}</span>
			<StatusLabel post={data.post} />
		</MetaLine>
		<div class="body">
			{#each paragraphs as paragraph, index (index)}
				<p>{paragraph}</p>
			{/each}
		</div>
	</div>
</article>

<style>
	.back {
		margin-bottom: 16px;
	}

	article {
		display: flex;
		align-items: flex-start;
		gap: 24px;
	}

	.text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.body {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin-top: 24px;
		white-space: pre-line;
	}

	@media (max-width: 700px) {
		article {
			gap: 14px;
		}
	}
</style>
