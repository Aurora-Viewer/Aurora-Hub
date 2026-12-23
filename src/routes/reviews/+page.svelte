<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconLock from '@tabler/icons-svelte/icons/lock';
	import { reviewsAddress } from '#lib/address.ts';
	import PullCard from '#lib/components/PullCard.svelte';
	import PullLines from '#lib/components/PullLines.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LONGEST_REVIEW, type ReviewAnswer, type ToReview } from '#lib/pulls.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.reviews);
	const pull = $derived(data.pull);

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<ReviewAnswer | { why: 'failed' }>();
	const answer = $derived(latest ?? form ?? undefined);
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);
	const said = $derived(answer && 'did' in answer ? t.did[answer.did](answer.title) : undefined);
	/** Said where they have something to do about it. */
	const unread = $derived(why === 'unread' ? t.wrong.unread : undefined);
	const noWords = $derived.by(() => {
		if (why === 'empty') return t.wrong.empty;
		return why === 'long' ? i18n.t.comments.long(LONGEST_REVIEW) : undefined;
	});
	const wrong = $derived.by(() => {
		if (why && why !== 'empty' && why !== 'long' && why !== 'unread') return t.wrong[why];
		if (answer || data.linked || !data.came || data.came === 'linked') return undefined;
		return i18n.t.profile.github[data.came];
	});

	let words = $state('');
	let isRead = $state(false);
	let heading = $state<HTMLElement>();
	let empty = $state<HTMLElement>();
	let busy = $state(false);

	const send: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect') await update();
			else {
				latest =
					result.type === 'success' || result.type === 'failure'
						? (result.data as ReviewAnswer)
						: { why: 'failed' };
				if ('did' in latest) words = '';
				if ('did' in latest || latest.why === 'changed') isRead = false;
				if ('did' in latest || latest.why === 'changed' || latest.why === 'unlinked') {
					await refreshAll();
					await tick();
					(heading ?? empty)?.focus();
				} else {
					await tick();
					if (unread) document.getElementById('review-read')?.focus();
					if (noWords) document.getElementById('review-text')?.focus();
				}
			}
			busy = false;
		};
	};
</script>

<svelte:head>
	<title>{i18n.t.teamPages.reviews} · {i18n.t.siteName}</title>
</svelte:head>

<div class="heading">
	<h1>{i18n.t.teamPages.reviews}</h1>
	{#if data.count > 0}<p>{t.waiting(data.count)}</p>{/if}
</div>
<div class="said">
	<p role="status">
		{#if said}<IconDone size={20} aria-hidden="true" />{said}{/if}
	</p>
	{#if wrong}
		<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</div>

{#if pull}
	{@const { additions, deletions, files, author, asked, checks } = pull}
	<PullCard {pull} words={pull.words} now={data.now} message={asked?.message} bind:heading>
		{#snippet facts()}
			<a href={pull.address} target="_blank" rel="external noopener">#{pull.number}</a>
			{#if asked}<span>{t.by(author, i18n.t.ago(asked.at, data.now))}</span>{/if}
			{#if pull.first}<span>{t.first}</span>{/if}
			<span>{t.size(additions, deletions, files)}</span>
			{#if checks !== 'passed'}<span>{t.checks[checks]}</span>{/if}
			{#each pull.labels as label (label)}<span>{label}</span>{/each}
		{/snippet}

		{#if pull.locked && pull.decides}
			<p class="note"><IconLock size={20} aria-hidden="true" />{t.founders}</p>
		{/if}
		<a class="button quiet" href="{pull.address}/files" target="_blank" rel="external noopener">
			<IconGitHub size={20} aria-hidden="true" />{t.changes}
		</a>
		{#if pull.mine}
			<p class="hint">{t.mine}</p>
		{:else if !data.linked}
			<p class="hint">{t.link}</p>
			<!-- It leaves the hub: the browser follows it. -->
			<form method="POST" action={resolve('/profile/github')}>
				<input type="hidden" name="from" value="reviews" />
				<button class="button">{t.linkButton}</button>
			</form>
		{:else}
			<!-- A new one starts empty; the same one keeps what was typed. -->
			<form method="POST" action={reviewsAddress(pull.number)} use:enhance={send}>
				<input type="hidden" name="number" value={pull.number} />
				<input type="hidden" name="head" value={pull.head} />
				{#if !pull.decides}
					<p class="note"><IconLock size={20} aria-hidden="true" />{t.locked}</p>
				{/if}
				<label for="review-text">{t.words}</label>
				<textarea
					id="review-text"
					class="words"
					name="text"
					rows="4"
					maxlength={LONGEST_REVIEW}
					bind:value={words}
					aria-invalid={!!noWords}
					aria-describedby={noWords ? 'review-text-error review-hint' : 'review-hint'}></textarea>
				{#if noWords}<p class="error" id="review-text-error" role="alert">{noWords}</p>{/if}
				<p class="hint" id="review-hint">{t.wordsHint}</p>
				{#if pull.decides}
					<label class="tick">
						<input
							id="review-read"
							type="checkbox"
							name="read"
							bind:checked={isRead}
							aria-invalid={!!unread}
							aria-describedby={unread ? 'review-read-error' : undefined}
						/>
						{t.read}
					</label>
					{#if unread}<p class="error" id="review-read-error" role="alert">{unread}</p>{/if}
					<button class="button" name="what" value="approved" aria-disabled={busy}>
						{t.approve}
					</button>
					<div class="two">
						<button class="button quiet" name="what" value="changes" aria-disabled={busy}>
							{t.ask}
						</button>
						<button class="button quiet" name="what" value="comment" aria-disabled={busy}>
							{t.comment}
						</button>
					</div>
				{:else}
					<button class="button" name="what" value="comment" aria-disabled={busy}>
						{t.comment}
					</button>
				{/if}
			</form>
		{/if}
	</PullCard>
{:else}
	<div class="clear">
		<IconDone size={48} aria-hidden="true" />
		<h2 bind:this={empty} tabindex="-1">{t.clear}</h2>
		<p>{t.clearHint}</p>
	</div>
{/if}

<PullLines title={t.also} pulls={data.others} address={reviewsAddress}>
	{#snippet end({ asked, locked }: ToReview)}
		{#if locked}<span class="founders">{t.founders}</span>{/if}
		{#if asked}<time datetime={asked.at.toISOString()}>{i18n.t.ago(asked.at, data.now)}</time>{/if}
	{/snippet}
</PullLines>
<PullLines title={t.answered} pulls={data.answered} />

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
		min-height: 24px;
		margin-block: 16px;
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
		flex: none;
		margin-top: 2px;
		color: var(--success);
	}

	.said .wrong,
	.said .wrong > :global(svg) {
		color: var(--danger);
	}

	.button {
		min-height: 52px;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 12px;
	}

	label {
		font-weight: 600;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.note {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
	}

	.note > :global(svg) {
		flex: none;
		margin-top: 1px;
		color: var(--amber);
	}

	.tick {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		font-weight: 400;
		cursor: pointer;
	}

	.error {
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.founders {
		color: var(--amber);
	}

	.two {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.two .button {
		flex: 1 1 auto;
		padding-inline: 16px;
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

	.clear h2:focus-visible {
		outline: none;
	}
</style>
