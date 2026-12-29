<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconFlag from '@tabler/icons-svelte/icons/flag';
	import IconComment from '@tabler/icons-svelte/icons/message';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import { page } from '$app/state';
	import { correctAddress, postAddress, readsEnglish } from '#lib/address.ts';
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
	import { shortViewer } from '#lib/viewer.ts';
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
	/** Under the title. A long one is at the end of the text. */
	const viewer = $derived(shortViewer(post.viewer));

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
	const staff = $derived(isTeam(data.person?.role));
	// Only its author and the moderators are here: nothing to vote for nor to follow.
	const shown = $derived(!post.hidden);
	const mayCorrect = $derived(post.mine && !data.readOnly && isCorrectable(post));
	const mayReportIt = $derived(
		shown && !post.reported && !data.blocked && mayReport(data.person, post)
	);
	const reporting = $derived(mayReportIt && readAsked('report') === 'post');
	let body = $state<HTMLElement>();
	let height = $state(0);

	readHere(() => ({ bell: data.bell, now: data.now, kind: post.kind, id: post.id }));
</script>

<svelte:head>
	<title>{post.title} · {i18n.t.siteName}</title>
</svelte:head>

<article aria-labelledby="post-title" class:alone={!shown}>
	<header>
		<h1 id="post-title">{said.title}</h1>
		<MetaLine>
			<span>{whoPosted(i18n.t, post)}</span>
			<time datetime={post.createdAt.toISOString()}>
				{i18n.t.ago(post.createdAt, data.now)}
			</time>
			{#if viewer}<span>{viewer}</span>{/if}
			{#if post.edited}<span>{i18n.t.comments.edited}</span>{/if}
			{#if data.english}
				<ReadInEnglish
					href={postAddress(post, readCommentsShown(page.url.searchParams), undefined, !reading)}
					{reading}
				/>
			{/if}
		</MetaLine>
	</header>

	{#if post.hidden}
		<NotShown {post} why={post.hidden} who={data.person} ondone={say} />
		{#if mayCorrect}<div class="others">{@render correct()}</div>{/if}
	{:else}
		<!-- What can be done with it, and where it is. It stays beside the text and the comments. -->
		<div class="side" bind:clientHeight={height} style:--height="{height}px">
			<div class="card">
				<div class="act">
					<div class="buttons">
						<VoteBox
							{post}
							describedby="post-title"
							ondone={say}
							wide
							calm={staff || over || post.status === 'declined'}
						/>
						<FollowButton {post} ondone={say} star />
						<a
							class="button quiet to-comments"
							href="#comments-title"
							title={i18n.t.comments.title}
							aria-label={i18n.t.comments.title}
						>
							<IconComment size={20} aria-hidden="true" />
						</a>
					</div>
					<div class="did" role="status">
						{#key latest}
							{#if done && done in t.done}
								<p>
									<IconCheck size={20} aria-hidden="true" />{t.done[done as keyof typeof t.done]}
								</p>
							{/if}
						{/key}
					</div>
					{#if !staff && !data.readOnly && !post.voted && !over}
						<p class="hint">{(post.status === 'declined' ? t.stillVote : t.whyVote)[post.kind]}</p>
					{/if}
				</div>
				<div class="progress"><Progress {post} now={data.now} {staff} /></div>
			</div>
			{#if data.person && data.work}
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
			{#if mayCorrect || mayReportIt || post.reported}
				<div class="others">
					{#if mayCorrect}{@render correct()}{/if}
					{#if mayReportIt && !reporting}
						<a
							class="other"
							id="report-post"
							href={askAddress(post, { report: 'post' })}
							rel="nofollow"
							data-sveltekit-reset="false"
							data-sveltekit-replacestate
						>
							<IconFlag size={18} aria-hidden="true" />{i18n.t.reporting.post}
						</a>
					{/if}
					{#if reporting || post.reported}
						<Report {post} about="post" reported={post.reported} refused={form} ondone={say} />
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	<section class="story" aria-labelledby="body-title">
		<h2 id="body-title" class="read-out" bind:this={body} tabindex="-1">{t.body[post.kind]}</h2>
		<PostText post={viewer ? { ...said, viewer: null } : said} />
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

	{#if shown}
		<div class="talk"><Comments {post} {data} {form} {done} ondone={say} /></div>
	{/if}
</article>

{#snippet correct()}
	<a class="other" href={correctAddress(post)}>
		<IconPencil size={18} aria-hidden="true" />{i18n.t.correcting.title}
	</a>
{/snippet}

<style>
	article {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 348px;
		grid-template-rows: auto auto 1fr;
		column-gap: 72px;
	}

	.alone {
		grid-template-columns: minmax(0, 860px);
	}

	/* The line of facts. */
	header :global(div) {
		margin-top: 14px;
	}

	header :global(p) {
		font-size: 15px;
		line-height: 22px;
	}

	.side {
		grid-area: 1 / 2 / -1;
		align-self: start;
		position: sticky;
		/* When it is higher than the window, its end stays in sight instead of its top. */
		top: min(24px, calc(100vh - var(--height) - 24px));
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.buttons {
		display: flex;
		gap: 8px;
	}

	.to-comments {
		display: none;
		width: 52px;
		padding: 0;
	}

	.hint,
	.did p {
		margin-top: 12px;
		font-size: 15px;
		line-height: 22px;
	}

	.hint {
		color: var(--text-2);
	}

	.did p {
		display: flex;
		gap: 8px;
		font-weight: 600;
	}

	.did :global(svg) {
		margin-top: 1px;
		color: var(--success);
	}

	.progress {
		padding-top: 16px;
		border-top: 1px solid var(--divider);
	}

	.others {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding-inline: 12px;
	}

	.other {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.other:hover {
		color: var(--text);
	}

	.alone .others {
		padding-inline: 0;
	}

	.side .others > :global(.asking) {
		width: auto;
		align-self: stretch;
		margin: 0 -12px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.story {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin-top: 28px;
	}

	.story :global(.written) {
		max-width: 760px;
		font-size: 18px;
		line-height: 29px;
	}

	.talk {
		min-width: 0;
		margin-top: 56px;
		padding-top: 40px;
		border-top: 1px solid var(--divider);
	}

	@keyframes gone {
		to {
			display: none;
		}
	}

	@media (max-width: 1239.98px) {
		article {
			column-gap: 40px;
		}
	}

	/* One column: where it is, the team's part, the text, the comments. What everyone does with it is
	   under the thumb, at the bottom of the window. */
	@media (max-width: 999.98px) {
		article {
			display: flex;
			flex-direction: column;
		}

		.side,
		.card {
			display: contents;
		}

		.progress {
			margin-top: 20px;
			padding: 0 16px;
			border-top: 0;
			border-radius: var(--radius-card);
			background: var(--surface);
		}

		.team-half {
			margin-top: 8px;
		}

		.story {
			order: 1;
		}

		.others {
			order: 2;
			margin-top: 16px;
			padding-inline: 0;
		}

		.talk {
			order: 3;
			margin-top: 32px;
			padding-top: 32px;
		}

		.act {
			position: sticky;
			z-index: 10;
			bottom: 0;
			order: 4;
			display: flex;
			flex-direction: column;
			/* At the end of the page, it is right on top of the footer. */
			margin: 40px calc(-1 * var(--side)) -80px;
			padding: 12px var(--side) 16px;
			border-top: 1px solid var(--divider);
			background: var(--field);
		}

		.to-comments {
			display: inline-flex;
		}

		.did {
			order: -1;
		}

		.hint {
			display: none;
		}

		/* Said long enough to be read, then the comments have the room again. */
		.did p {
			margin-block: 0 12px;
			animation: gone 0s 8s forwards;
		}

		/* What gets the focus is never under that bar. */
		:global(html:has(.to-comments)) {
			scroll-padding-bottom: 96px;
		}
	}

	@media (max-width: 700px) {
		h1 {
			font-size: 26px;
			line-height: 33px;
		}

		.story {
			margin-top: 24px;
		}

		.story :global(.written) {
			font-size: 17px;
			line-height: 27px;
		}
	}
</style>
