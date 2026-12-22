<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import { page } from '$app/state';
	import { signInFor } from '#lib/address.ts';
	import type { Answer } from '#lib/board.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import VoteBox from '#lib/components/VoteBox.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import Comments from './Comments.svelte';
	import FollowButton from './FollowButton.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
	const post = $derived(data.post);

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<{ on: number; answer: Answer | undefined }>();
	const done = $derived(
		latest?.on === post.id ? latest.answer?.done : (form?.done ?? page.state.done)
	);
	const say = (answer: Answer | undefined) => {
		latest = { on: post.id, answer };
	};

	const over = $derived(post.status === 'fixed' || post.status === 'released');
</script>

<svelte:head>
	<title>{post.title} · {i18n.t.siteName}</title>
</svelte:head>

<article aria-labelledby="post-title">
	<div class="card">
		<VoteBox {post} describedby="post-title" ondone={say} />
		<h1 id="post-title">{post.title}</h1>
		<div class="about">
			<div class="line">
				<MetaLine>
					<span>{post.author ? t.by[post.kind](post.author) : t.byDeleted[post.kind]}</span>
					<time datetime={post.createdAt.toISOString()}>
						{i18n.t.ago(post.createdAt, data.now)}
					</time>
					<StatusLabel {post} />
				</MetaLine>
				<FollowButton {post} ondone={say} />
			</div>
			{#if !data.person}
				<a class="text-link" href={signInFor(post, 'vote')}>
					{t.signInToVote[post.kind]}
				</a>
			{:else if !post.voted && !over}
				<p class="hint">{(post.status === 'declined' ? t.stillVote : t.whyVote)[post.kind]}</p>
			{/if}
			<div role="status">
				{#if done && done in t.done}
					<p class="done">
						<IconCheck size={20} aria-hidden="true" />{t.done[done as keyof typeof t.done]}
					</p>
				{/if}
			</div>
		</div>
	</div>

	<div class="columns">
		<section aria-labelledby="body-title">
			<h2 id="body-title">{t.body[post.kind]}</h2>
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
				<p class="viewer">{t.viewer} {post.viewer}</p>
			{/if}
		</section>
		<Comments {post} {data} {form} {done} ondone={say} />
	</div>
</article>

<style>
	.card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: start;
		gap: 8px 24px;
		padding: 28px 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.about {
		grid-column: 2;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	.line {
		width: 100%;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 24px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.done {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.done > :global(svg) {
		color: var(--success);
	}

	.columns {
		display: grid;
		gap: 56px;
		margin-top: 48px;
	}

	section {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	h3 {
		margin-top: 16px;
	}

	.viewer {
		max-width: 720px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	@media (min-width: 1100px) {
		.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 700px) {
		.card {
			gap: 16px;
			padding: 20px 16px;
		}

		.about {
			grid-column: 1 / -1;
		}

		/* Under the star, which has a line of its own here. */
		.hint,
		.done {
			margin-top: 12px;
		}
	}
</style>
