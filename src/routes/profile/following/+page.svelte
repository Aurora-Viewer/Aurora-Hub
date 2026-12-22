<script lang="ts">
	import IconStar from '@tabler/icons-svelte/icons/star';
	import { goto } from '$app/navigation';
	import { boardAddress, profileAddress } from '#lib/address.ts';
	import { MOST_ROWS, ROWS_PER_PAGE, type Answer, type PostRow } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import FollowButton from '#lib/components/FollowButton.svelte';
	import PostList from '#lib/components/PostList.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile);

	const followed = $derived(new Map(data.posts.map((post) => [post.id, post.followed])));

	/** A row whose star is put out stays there, so that the star can be pressed again. */
	const keep = (id: number) => () =>
		goto(
			profileAddress('following', {
				rows: data.rows,
				kept: [...data.kept.filter((one) => one !== id), id]
			}),
			{ replace: true, reset: false, refreshAll: true }
		);

	let said = $state('');
	const say = (answer: Answer | undefined) => {
		said = answer?.done === 'unfollowed' ? i18n.t.post.done.unfollowed : i18n.t.post.done.followed;
	};
</script>

<svelte:head>
	<title>{t.following} · {i18n.t.siteName}</title>
</svelte:head>

<h2 class="read-out">{t.following}</h2>
<p class="read-out" role="status">{said}</p>
{#if data.posts.length > 0}
	<PostList
		posts={data.posts}
		more={data.more && data.rows < MOST_ROWS
			? profileAddress('following', { rows: data.rows + ROWS_PER_PAGE, kept: data.kept })
			: undefined}
	>
		{#snippet end(post: PostRow, titleId: string)}
			<FollowButton
				post={{ ...post, followed: followed.get(post.id) ?? true }}
				bring={keep(post.id)}
				ondone={say}
				describedby={titleId}
				short
			/>
		{/snippet}
	</PostList>
{:else}
	<EmptyList icon={IconStar} title={t.noFollowing} text={t.noFollowingHint}>
		<a class="button" href={boardAddress('problems', {})}>{t.seePosts}</a>
	</EmptyList>
{/if}
