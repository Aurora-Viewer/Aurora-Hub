<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconCopy from '@tabler/icons-svelte/icons/copy';
	import IconAdult from '@tabler/icons-svelte/icons/eye-off';
	import IconFlag from '@tabler/icons-svelte/icons/flag';
	import IconSpam from '@tabler/icons-svelte/icons/speakerphone';
	import IconNew from '@tabler/icons-svelte/icons/user-plus';
	import IconMany from '@tabler/icons-svelte/icons/users';
	import { blocksAddress, moderationAddress, postAddress } from '#lib/address.ts';
	import ByAi from '#lib/components/ByAi.svelte';
	import LabelList from '#lib/components/LabelList.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import PostText from '#lib/components/PostText.svelte';
	import ReadInEnglish from '#lib/components/ReadInEnglish.svelte';
	import TeamBox from '#lib/components/TeamBox.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LONGEST_SENTENCES } from '#lib/progress.ts';
	import { can } from '#lib/roles.ts';
	import { whoPosted, whoSaid } from '#lib/signed.ts';
	import type { ActionData, PageProps } from './$types';
	import OneOfTwo from './OneOfTwo.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.moderation);

	const now = $derived(data.queue.now);
	// Two posts to compare come first, asked for or not.
	const pair = $derived(data.pair ?? (now?.item.is === 'double' ? now.item.pair : undefined));
	/** One post, and what is asked about it. */
	const one = $derived(!pair && now && now.item.is !== 'double' ? now.item : undefined);
	/** The address of the queue with this one at the end. */
	const later = $derived(
		moderationAddress({
			skipped:
				data.pair || !now ? data.skipped : [...data.skipped.filter((id) => id !== now.id), now.id]
		})
	);
	const alone = $derived(data.queue.count <= 1 && !data.pair);
	/** The comment that was reported, when it is not the post. */
	const comment = $derived(one?.is === 'reported' ? one.comment : undefined);
	/** The reports that show: more of them say no more. */
	const MOST_REPORTS = 5;
	/** What was skipped stays so after a button, without JavaScript too. */
	const kept = $derived(data.skipped.length > 0 ? `&skipped=${data.skipped.join('.')}` : '');

	/** A post in the words to read: its own, or what they say in English. */
	const read = <T extends { id: number }>(post: T): T =>
		data.english.includes(post.id) ? { ...post, ...data.translated.get(post.id) } : post;
	/** The same page, with this one in the other words. */
	const turned = (id: number) =>
		moderationAddress({
			skipped: data.skipped,
			pair: data.pair && [data.pair.goes.id, data.pair.stays.id],
			english: data.english.includes(id)
				? data.english.filter((one) => one !== id)
				: [...data.english, id]
		});

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<Exclude<ActionData, null> | { why: 'failed' | undefined }>();
	const answer = $derived(latest ?? form ?? undefined);
	const decided = $derived(answer && 'decided' in answer ? answer.decided : undefined);
	const answered = $derived(answer && 'answered' in answer ? answer.answered : undefined);
	const undone = $derived(!!answer && 'undone' in answer && answer.undone);
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);
	/** What is wrong with the reason they wrote is said under it. */
	const noReason = $derived.by(() => {
		if (why === 'empty') return i18n.t.teamHalf.empty;
		return why === 'long' ? i18n.t.comments.long(LONGEST_SENTENCES) : undefined;
	});
	const wrong = $derived.by(() => {
		if (!why || noReason) return undefined;
		if (why === 'failed') return i18n.t.teamHalf.failed;
		if (why === 'frozen') return i18n.t.freeze.stopped(data.freeze?.labels ?? []);
		if (why === 'edited') return i18n.t.blocks.wrong.late;
		return why === 'late' ? i18n.t.teamHalf.late : t.changed;
	});
	const said = $derived.by(() => {
		if (undone) return t.undone;
		if (decided) {
			const { what, post, other, hasAuthor } = decided;
			return t.did[what](post.title, other?.title ?? '', hasAuthor);
		}
		return answered ? t.did[answered.what](answered.post.title) : '';
	});
	/** The button that makes an issue on GitHub asks first. */
	const sure = $derived(!!answer && 'sure' in answer && answer.sure === now?.id);
	let reason = $state('');
	/** Not done, but it can be tried again: the same post stays there, with what was written. */
	const KEPT: string[] = ['empty', 'long', 'failed', 'frozen'];

	let heading = $state<HTMLElement>();
	let busy = $state(false);

	async function focusOn(id: string) {
		await tick();
		document.getElementById(id)?.focus();
	}

	/** "Cancel": the button that asked is back. */
	function keep(event: Event) {
		event.preventDefault();
		latest = { why: undefined };
		void focusOn('start');
	}

	const decide: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect') await update();
			else {
				latest =
					result.type === 'success' || result.type === 'failure'
						? (result.data as Exclude<ActionData, null>)
						: { why: 'failed' };
				// The two that were asked for are decided: the queue goes on.
				if (data.pair && result.type === 'success') {
					await goto(moderationAddress({ skipped: data.skipped }), { replace: true, reset: false });
				}
				if ('sure' in latest) {
					await focusOn('start-yes');
				} else {
					const stays = 'why' in latest && !!latest.why && KEPT.includes(latest.why);
					if (!stays) reason = '';
					// Something more urgent could take its place while they answer. A freeze that began has
					// to show, though.
					if (!stays || why === 'frozen') await refreshAll();
					await tick();
					// The next one is there: it is what comes now.
					if (!stays) heading?.focus();
					else if (noReason) await focusOn('team-text');
				}
			}
			busy = false;
		};
	};
</script>

<svelte:head>
	<title>{i18n.t.teamPages.moderation} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet button(action: string, words: string, look: string)}
	<button class="button {look}" formaction="?/{action}{kept}" aria-disabled={busy}>{words}</button>
{/snippet}

{#snippet english(id: number)}
	{#if data.translated.has(id)}
		<ReadInEnglish href={turned(id)} reading={data.english.includes(id)} />
	{/if}
{/snippet}

{#snippet skip()}
	{#if !alone}
		<a class="text-link" href={later} title={t.skipHint}>{t.skip}</a>
	{/if}
{/snippet}

<div class="heading">
	<h1>{i18n.t.teamPages.moderation}</h1>
	{#if data.queue.count > 0}<p>{t.waiting(data.queue.count)}</p>{/if}
	{#if data.blocked > 0}
		<a class="text-link" href={blocksAddress()}>{i18n.t.blocks.count(data.blocked)}</a>
	{/if}
</div>

<div class="said">
	<p role="status">
		{#if said}<IconDone size={20} aria-hidden="true" /><span>{said}</span>{/if}
	</p>
	{#if decided && !undone}
		<form method="POST" action="?/undo" use:enhance={decide}>
			<input type="hidden" name="id" value={decided.id} />
			<button class="text-link" aria-disabled={busy}>{t.undo}</button>
		</form>
		{#if decided.writer}
			{@const { username, commentId } = decided.writer}
			<a
				class="text-link"
				href={blocksAddress(commentId ? { comment: commentId } : { post: decided.post.id })}
			>
				{i18n.t.blocks.block(username)}
			</a>
		{/if}
	{:else if answered?.step && !undone}
		<form method="POST" action="?/takeBack" use:enhance={decide}>
			<input type="hidden" name="id" value={answered.post.id} />
			<input type="hidden" name="step" value={answered.step} />
			<button class="text-link" aria-disabled={busy}>{t.undo}</button>
		</form>
	{/if}
	{#if wrong}
		<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</div>

{#if pair}
	{@const { goes, stays, shared, why } = pair}
	<section class="card" aria-labelledby="queue-title">
		<div class="two">
			<OneOfTwo post={read(goes)} label={t.goes}>{@render english(goes.id)}</OneOfTwo>
			<OneOfTwo post={read(stays)} label={t.stays}>{@render english(stays.id)}</OneOfTwo>
		</div>
		<form class="decision" method="POST" use:enhance={decide}>
			<p class="label"><IconCopy size={20} aria-hidden="true" />{t.double}</p>
			<h2 id="queue-title" bind:this={heading} tabindex="-1">{t.compare}</h2>
			{#if why}
				<p class="why">{why}</p>
				<MetaLine><ByAi /></MetaLine>
			{:else if shared.length > 0}
				<p class="why">{i18n.t.posting.shared(shared)}</p>
			{/if}
			<input type="hidden" name="id" value={goes.id} />
			<input type="hidden" name="other" value={stays.id} />
			<div class="buttons">
				{@render button('merge', t.merge(stays.id), '')}
				{@render button('separate', t.separate, 'quiet')}
			</div>
			<p class="hint">{t.mergeHint}</p>
			{@render skip()}
		</form>
	</section>
{:else if one}
	{@const post = read(one.post)}
	<section class="card" aria-labelledby="queue-title">
		<div class="one">
			<h2 id="queue-title" bind:this={heading} tabindex="-1">
				<a href="{postAddress(post)}{comment ? `#comment-${String(comment.id)}` : ''}">
					{comment ? i18n.t.reporting.on(post.title) : post.title}
				</a>
			</h2>
			<MetaLine>
				{#if comment}
					<span>{whoSaid(i18n.t, comment)}</span>
					<time datetime={comment.createdAt.toISOString()}>
						{i18n.t.ago(comment.createdAt, data.now)}
					</time>
					{#if comment.edited}<span>{i18n.t.comments.edited}</span>{/if}
				{:else}
					<span>{whoPosted(i18n.t, post)}</span>
					<time datetime={post.createdAt.toISOString()}>
						{i18n.t.ago(post.createdAt, data.now)}
					</time>
					{#if post.edited}<span>{i18n.t.comments.edited}</span>{/if}
					{#if one.is !== 'new-account'}
						<span>{i18n.t.post.vote[post.kind](post.votes)}</span>
						<span>{i18n.t.post.comments(post.comments)}</span>
					{/if}
					{@render english(post.id)}
				{/if}
			</MetaLine>
			{#if one.is === 'ready' && one.labels.length > 0}
				<div class="labels"><LabelList labels={one.labels} name={i18n.t.labels.title} /></div>
			{/if}
			<div class="text">
				{#if one.is === 'adult'}
					<Pictures pictures={[one.picture]} whole />
				{:else if comment}
					<WrittenText text={comment.written} />
					<Pictures pictures={comment.pictures} />
				{:else}
					<PostText {post} />
				{/if}
			</div>
		</div>
		{#if one.is === 'closed'}
			<div class="decision">
				<p class="label">
					<IconGitHub size={20} aria-hidden="true" />{t.closed}
					{#if one.issue?.address && one.issue.number}
						<a
							href={one.issue.address}
							rel="external noopener"
							aria-label={i18n.t.teamHalf.issue.number(one.issue.number)}
						>
							#{one.issue.number}
						</a>
					{/if}
				</p>
				<p class="why">{t.closedHint}</p>
				<div class="reason">
					<TeamBox
						action="?/decline{kept}"
						label={i18n.t.teamHalf.notPlanned.label}
						example={i18n.t.teamHalf.notPlanned.example}
						send={i18n.t.teamHalf.notPlanned.send}
						bind:text={reason}
						wrong={noReason}
						onsend={decide}
					>
						<input type="hidden" name="id" value={post.id} />
					</TeamBox>
				</div>
				<form method="POST" use:enhance={decide}>
					<input type="hidden" name="id" value={post.id} />
					{@render button('openAgain', t.doIt, 'quiet')}
				</form>
				{@render skip()}
			</div>
		{:else}
			<form class="decision" method="POST" use:enhance={decide}>
				<input type="hidden" name="id" value={post.id} />
				{#if one.is === 'reported'}
					{@const { pictures } = comment ?? post}
					{#if comment}<input type="hidden" name="comment" value={comment.id} />{/if}
					<input type="hidden" name="version" value={one.version} />
					<p class="label">
						<IconFlag size={20} aria-hidden="true" />{i18n.t.reporting.by(one.reports.length)}
					</p>
					<ul class="reports">
						{#each one.reports.slice(0, MOST_REPORTS) as report (report.id)}
							<li>
								<strong>{i18n.t.reporting.faults[report.fault]}</strong>
								{#if report.words}<p>{report.words}</p>{/if}
								<MetaLine>
									<span>{report.by}</span>
									<time datetime={report.createdAt.toISOString()}>
										{i18n.t.ago(report.createdAt, data.now)}
									</time>
								</MetaLine>
							</li>
						{/each}
					</ul>
					<div class="buttons">
						{@render button('hideReported', i18n.t.hiding[comment ? 'comment' : 'post'], '')}
						{#if pictures.some((picture) => !picture.adult)}
							{@const { mark } = i18n.t.reporting}
							{@render button(
								'markReported',
								pictures.length === 1 ? mark.one : mark.several,
								'quiet'
							)}
						{/if}
						{@render button('keep', i18n.t.looks.fine, 'quiet')}
					</div>
					<p class="hint">{i18n.t.reporting.hint}</p>
					{@render skip()}
				{:else if one.is === 'new-account'}
					<p class="label"><IconNew size={20} aria-hidden="true" />{t.newAccount}</p>
					<p class="why">{t.held(one.days)}</p>
					<div class="buttons">
						{@render button('publish', t.publish, '')}
						{@render button('reject', t.reject, 'quiet danger')}
					</div>
					<p class="hint">{t.publishHint}</p>
					{@render skip()}
				{:else if one.is === 'spam'}
					<p class="label"><IconSpam size={20} aria-hidden="true" />{i18n.t.looks.spam}</p>
					<p class="why">{one.why}</p>
					<MetaLine><ByAi /></MetaLine>
					<div class="buttons">
						{@render button('hide', i18n.t.hiding.post, '')}
						{@render button('notSpam', i18n.t.looks.fine, 'quiet')}
					</div>
					<p class="hint">{i18n.t.looks.spamHint}</p>
					{@render skip()}
				{:else if one.is === 'adult'}
					<input type="hidden" name="picture" value={one.picture.id} />
					<p class="label"><IconAdult size={20} aria-hidden="true" />{i18n.t.looks.adult}</p>
					<MetaLine><ByAi /></MetaLine>
					<div class="buttons">
						{@render button('adult', i18n.t.looks.mark, '')}
						{@render button('notAdult', i18n.t.looks.fine, 'quiet')}
					</div>
					<p class="hint">{i18n.t.looks.markHint}</p>
					{@render skip()}
				{:else}
					{@const start = i18n.t.teamHalf.start}
					{@const needs = one.frozen ? data.freeze?.labels : undefined}
					{@const stopped = !!needs && !can(data.person, 'freeze')}
					<p class="label"><IconMany size={20} aria-hidden="true" />{t.ready}</p>
					{#if sure && !stopped}
						<p class="why" id="start-ask">{needs ? i18n.t.freeze.ask(needs) : start.ask}</p>
						{#if needs}<input type="hidden" name="anyway" value="yes" />{/if}
						<p class="hint">{start.hint}</p>
						<input type="hidden" name="sure" value="yes" />
						<div class="buttons">
							<button
								class="button"
								id="start-yes"
								formaction="?/start{kept}"
								aria-describedby="start-ask"
								aria-disabled={busy}
							>
								{needs ? i18n.t.freeze.yes : start.yes}
							</button>
						</div>
						<a class="text-link" href={moderationAddress({ skipped: data.skipped })} onclick={keep}>
							{i18n.t.teamHalf.cancel}
						</a>
					{:else}
						<p class="why" id="ready-ask">{t.readyAsk}</p>
						<div class="buttons">
							<button
								class={['button', { stopped }]}
								id="start"
								formaction="?/start{kept}"
								aria-disabled={busy || stopped}
								aria-describedby={stopped ? 'start-stopped' : 'ready-ask'}
								onclick={(event) => {
									if (stopped) event.preventDefault();
								}}
							>
								{start.open[post.kind]}
							</button>
							{#if stopped && needs}
								<p class="hint" id="start-stopped">{i18n.t.freeze.stopped(needs)}</p>
							{/if}
							{@render button('notYet', t.notYet, 'quiet')}
						</div>
						<p class="hint">{t.notYetHint}</p>
						{@render skip()}
					{/if}
				{/if}
			</form>
		{/if}
	</section>
{:else}
	<div class="clear">
		<IconDone size={48} aria-hidden="true" />
		<h2 bind:this={heading} tabindex="-1">{t.clear}</h2>
		<p>{t.clearHint}</p>
	</div>
{/if}
{#if data.queue.next && !data.pair}<p class="next">{t.next(data.queue.next)}</p>{/if}

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 16px;
	}

	.heading p {
		color: var(--text-2);
	}

	.said {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		min-height: 44px;
		margin-block: 12px;
	}

	.said p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.said p > :global(svg) {
		margin-top: 2px;
	}

	.said p:not(.wrong) > :global(svg) {
		color: var(--success);
	}

	.said .wrong {
		color: var(--danger);
	}

	/* A decision card: what it is about on the left, what to do on the right. */
	.card {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.two,
	.one,
	.decision {
		min-width: 0;
		padding: 28px 32px;
	}

	.two {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 32px;
	}

	.one h2 a {
		color: var(--text);
	}

	h2:focus-visible {
		outline: none;
	}

	.labels {
		margin-top: 8px;
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin-top: 20px;
	}

	.decision {
		display: flex;
		flex-direction: column;
		gap: 8px;
		border-left: 1px solid var(--divider);
	}

	.label {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.why {
		font-size: 16px;
		line-height: 24px;
	}

	.reports {
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin-top: 4px;
	}

	.reports strong {
		font-weight: 600;
	}

	.reports p {
		overflow-wrap: anywhere;
	}

	.buttons {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 12px;
	}

	.reason {
		margin-block: 12px 4px;
	}

	/* The two answers are one column here too. */
	.decision form .button,
	.reason :global(.button) {
		width: 100%;
		min-height: 52px;
	}

	.button.danger {
		color: var(--danger);
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.decision .text-link {
		align-self: flex-start;
	}

	.next {
		margin-top: 16px;
		overflow: hidden;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.clear {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		padding-block: 64px;
		color: var(--text-2);
		text-align: center;
	}

	.clear > :global(svg) {
		color: var(--success);
	}

	.clear h2 {
		margin-top: 8px;
		color: var(--text);
	}

	@media (max-width: 1000px) {
		.card {
			grid-template-columns: minmax(0, 1fr);
		}

		.decision {
			border-top: 1px solid var(--divider);
			border-left: 0;
		}
	}

	@media (max-width: 700px) {
		.two,
		.one,
		.decision {
			padding: 20px 16px;
		}

		.two {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}

		.two > :global(* + *) {
			margin-top: 20px;
			padding-top: 20px;
			border-top: 1px solid var(--divider);
		}
	}
</style>
