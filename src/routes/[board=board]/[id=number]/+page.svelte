<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconFlag from '@tabler/icons-svelte/icons/flag';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import { page } from '$app/state';
	import { correctAddress, postAddress, readsEnglish, signInFor } from '#lib/address.ts';
	import { isCorrectable, readCommentsShown, type Answer } from '#lib/board.ts';
	import FollowButton from '#lib/components/FollowButton.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import PostText from '#lib/components/PostText.svelte';
	import ReadInEnglish from '#lib/components/ReadInEnglish.svelte';
	import VoteBox from '#lib/components/VoteBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { mayReport } from '#lib/moderation.ts';
	import { isOver } from '#lib/progress.ts';
	import { readHere } from '#lib/read-here.svelte.ts';
	import { isTeam } from '#lib/roles.ts';
	import { whoPosted } from '#lib/signed.ts';
	import type { PageProps } from './$types';
	import Comments from './Comments.svelte';
	import Merged from './Merged.svelte';
	import { askAddress, readAsked } from './hiding.ts';
	import NotShown from './NotShown.svelte';
	import Progress from './Progress.svelte';
	import Report from './Report.svelte';
	import TeamHalf from './TeamHalf.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
	const post = $derived(data.post);
	const reading = $derived(data.english !== undefined && readsEnglish(page.url.searchParams));
	/** What is read of it: their own words, or what they say in English. */
	const said = $derived(reading ? { ...post, ...data.english } : post);

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<{ on: number; answer: Answer | undefined }>();
	const done = $derived(
		latest?.on === post.id ? latest.answer?.done : (form?.done ?? page.state.done)
	);
	const say = (answer: Answer | undefined) => {
		latest = { on: post.id, answer };
	};

	const over = $derived(isOver(post.status));
	// Only its author and the moderators are here: nothing to vote for nor to follow.
	const shown = $derived(!post.hidden);
	const mayCorrect = $derived(post.mine && !data.readOnly && isCorrectable(post));
	const mayReportIt = $derived(
		shown && !post.reported && !data.blocked && mayReport(data.person, post)
	);
	const reporting = $derived(mayReportIt && readAsked('report') === 'post');
	let body = $state<HTMLElement>();

	readHere(() => ({ bell: data.bell, now: data.now, kind: post.kind, id: post.id }));
</script>

<svelte:head>
	<title>{post.title} · {i18n.t.siteName}</title>
</svelte:head>

<article aria-labelledby="post-title">
	<div
		class="card"
		class:team={shown && isTeam(data.person?.role)}
		class:highlight={data.work?.highlight}
	>
		<div class="post" class:alone={!shown}>
			{#if shown}<VoteBox {post} describedby="post-title" ondone={say} />{/if}
			<h1 id="post-title">{said.title}</h1>
			<div class="about">
				<div class="line">
					<MetaLine>
						<span>{whoPosted(i18n.t, post)}</span>
						<time datetime={post.createdAt.toISOString()}>
							{i18n.t.ago(post.createdAt, data.now)}
						</time>
						{#if post.edited}<span>{i18n.t.comments.edited}</span>{/if}
						{#if data.english}
							<ReadInEnglish
								href={postAddress(
									post,
									readCommentsShown(page.url.searchParams),
									undefined,
									!reading
								)}
								{reading}
							/>
						{/if}
					</MetaLine>
					{#if shown || mayCorrect}
						<div class="side">
							{#if shown}<FollowButton {post} ondone={say} />{/if}
							{#if mayCorrect}
								<a
									class="tool"
									title={i18n.t.correcting.title}
									aria-label={i18n.t.correcting.title}
									href={correctAddress(post)}
								>
									<IconPencil size={20} aria-hidden="true" />
								</a>
							{/if}
							{#if mayReportIt && !reporting}
								<a
									class="tool"
									id="report-post"
									title={i18n.t.reporting.post}
									aria-label={i18n.t.reporting.post}
									href={askAddress(post, { report: 'post' })}
									rel="nofollow"
									data-sveltekit-reset="false"
									data-sveltekit-replacestate
								>
									<IconFlag size={20} aria-hidden="true" />
								</a>
							{/if}
						</div>
					{/if}
				</div>
				{#if !shown || data.readOnly}
					<!-- Why is said under it, or on top of the page. -->
				{:else if !data.person}
					<a class="text-link" href={signInFor(post, 'vote')}>
						{t.signInToVote[post.kind]}
					</a>
				{:else if !post.voted && !over}
					<p class="hint">{(post.status === 'declined' ? t.stillVote : t.whyVote)[post.kind]}</p>
				{/if}
				<div role="status">
					{#if shown && done && done in t.done}
						<p class="done">
							<IconCheck size={20} aria-hidden="true" />{t.done[done as keyof typeof t.done]}
						</p>
					{/if}
				</div>
				{#if reporting || (post.reported && shown)}
					<Report {post} about="post" reported={post.reported} refused={form} ondone={say} />
				{/if}
			</div>
			{#if post.hidden}
				<NotShown {post} why={post.hidden} who={data.person} ondone={say} />
			{:else}
				<div class="progress"><Progress {post} now={data.now} /></div>
			{/if}
		</div>
		{#if shown && data.person && data.work}
			{#key post.id}
				<div class="team-half">
					<TeamHalf
						{post}
						now={data.now}
						who={data.person}
						github={data.github}
						labels={data.labels}
						freeze={data.freeze}
						work={data.work}
						plan={data.plan}
						crashes={data.crashes}
						doubles={data.doubles}
						tests={data.tests}
						asking={data.comments.pinned !== undefined}
						{done}
						ondone={say}
					/>
				</div>
			{/key}
		{/if}
	</div>

	<div class="columns">
		<section aria-labelledby="body-title">
			<h2 id="body-title" bind:this={body} tabindex="-1">{t.body[post.kind]}</h2>
			<PostText post={said} />
			{#if shown && data.merged.length > 0}
				<Merged
					kind={post.kind}
					merged={data.merged}
					now={data.now}
					ondone={say}
					onempty={() => body?.focus()}
				/>
			{/if}
		</section>
		{#if shown}<Comments {post} {data} {form} {done} ondone={say} />{/if}
	</div>
</article>

<style>
	.card {
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	/* Over the line between its two halves. */
	.highlight {
		outline: 2px solid var(--highlight);
		outline-offset: -2px;
	}

	.post {
		min-width: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: start;
		align-content: start;
		gap: 8px 24px;
		padding: 28px 32px;
	}

	.progress {
		grid-column: 1 / -1;
		margin-top: 20px;
	}

	.team-half {
		padding: 28px 32px;
		border-top: 1px solid var(--divider);
	}

	@media (min-width: 1000px) {
		.team {
			display: grid;
			grid-template-columns: minmax(0, 2fr) minmax(320px, 1fr);
		}

		.team-half {
			border-top: 0;
			border-left: 1px solid var(--divider);
		}
	}

	.alone {
		grid-template-columns: minmax(0, 1fr);
	}

	.alone > .about {
		grid-column: 1;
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

	.side {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.tool {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin-right: -8px;
		border-radius: var(--radius);
		color: var(--text-3);
	}

	.tool:hover {
		background: var(--surface-2);
		color: var(--text);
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

	h2:focus-visible {
		outline: none;
	}

	@media (min-width: 1100px) {
		.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 700px) {
		.post {
			gap: 16px;
			padding: 20px 16px;
		}

		.progress {
			margin-top: 4px;
		}

		.team-half {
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
