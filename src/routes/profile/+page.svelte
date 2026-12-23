<script lang="ts">
	import IconEmpty from '@tabler/icons-svelte/icons/message-2-plus';
	import { postingAddress, profileAddress } from '#lib/address.ts';
	import { MOST_ROWS, ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import PostList from '#lib/components/PostList.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile);
</script>

<svelte:head>
	<title>{t.posts} · {i18n.t.siteName}</title>
</svelte:head>

<h2 class="read-out">{t.posts}</h2>
{#if data.posts.length > 0}
	<PostList
		posts={data.posts}
		more={data.more && data.rows < MOST_ROWS
			? profileAddress('posts', { rows: data.rows + ROWS_PER_PAGE })
			: undefined}
	/>
{:else}
	<EmptyList icon={IconEmpty} title={t.noPosts} text={t.noPostsHint}>
		{#if !data.readOnly}
			<a class="button" href={postingAddress({})}>{i18n.t.header.post}</a>
		{/if}
	</EmptyList>
{/if}
