<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconCopy from '@tabler/icons-svelte/icons/copy';
	import IconNew from '@tabler/icons-svelte/icons/user-plus';
	import { moderationAddress, postAddress } from '#lib/address.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import PostText from '#lib/components/PostText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { ActionData, PageProps } from './$types';
	import OneOfTwo from './OneOfTwo.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.moderation);

	const now = $derived(data.queue.now);
	// Two posts to compare come first, asked for or not.
	const pair = $derived(data.pair ?? (now?.item.is === 'double' ? now.item.pair : undefined));
	const fresh = $derived(!pair && now?.item.is === 'new-account' ? now.item : undefined);
	/** The address of the queue with this one at the end. */
	const later = $derived(
		moderationAddress({
			skipped:
				data.pair || !now ? data.skipped : [...data.skipped.filter((id) => id !== now.id), now.id]
		})
	);
	const alone = $derived(data.queue.count <= 1 && !data.pair);

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<Exclude<ActionData, null> | { why: 'failed' }>();
	const answer = $derived(latest ?? form ?? undefined);
	const decided = $derived(answer && 'decided' in answer ? answer.decided : undefined);
	const undone = $derived(!!answer && 'undone' in answer && answer.undone);
	const wrong = $derived.by(() => {
		if (!answer || !('why' in answer)) return undefined;
		if (answer.why === 'failed') return i18n.t.teamHalf.failed;
		return answer.why === 'late' ? i18n.t.teamHalf.late : t.changed;
	});
	const said = $derived.by(() => {
		if (!decided) return '';
		if (undone) return t.undone;
		const { what, post, other } = decided;
		return t.did[what](post.title, other?.title ?? '');
	});

	let heading = $state<HTMLElement>();
	let busy = $state(false);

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
				if (result.type !== 'error') await refreshAll();
				await tick();
				// The next one is there: it is what comes now.
				heading?.focus();
			}
			busy = false;
		};
	};
</script>

<svelte:head>
	<title>{i18n.t.teamPages.moderation} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet button(action: string, words: string, look: string)}
	<button class="button {look}" formaction="?/{action}" aria-disabled={busy}>{words}</button>
{/snippet}

{#snippet skip()}
	{#if !alone}
		<a class="text-link" href={later} title={t.skipHint}>{t.skip}</a>
	{/if}
{/snippet}

<div class="heading">
	<h1>{i18n.t.teamPages.moderation}</h1>
	{#if data.queue.count > 0}<p>{t.waiting(data.queue.count)}</p>{/if}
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
	{/if}
	{#if wrong}
		<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</div>

{#if pair}
	{@const { goes, stays, shared } = pair}
	<section class="card" aria-labelledby="queue-title">
		<div class="two">
			<OneOfTwo post={goes} label={t.goes} />
			<OneOfTwo post={stays} label={t.stays} />
		</div>
		<form class="decision" method="POST" use:enhance={decide}>
			<p class="label"><IconCopy size={20} aria-hidden="true" />{t.double}</p>
			<h2 id="queue-title" bind:this={heading} tabindex="-1">{t.compare}</h2>
			{#if shared.length > 0}<p class="why">{i18n.t.posting.shared(shared)}</p>{/if}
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
{:else if fresh}
	{@const { post, days } = fresh}
	<section class="card" aria-labelledby="queue-title">
		<div class="one">
			<h2 id="queue-title" bind:this={heading} tabindex="-1">
				<a href={postAddress(post)}>{post.title}</a>
			</h2>
			<MetaLine>
				<span>
					{post.author ? i18n.t.post.by[post.kind](post.author) : i18n.t.post.byDeleted[post.kind]}
				</span>
				<time datetime={post.createdAt.toISOString()}>{i18n.t.ago(post.createdAt, data.now)}</time>
			</MetaLine>
			<div class="text"><PostText {post} /></div>
		</div>
		<form class="decision" method="POST" use:enhance={decide}>
			<p class="label"><IconNew size={20} aria-hidden="true" />{t.newAccount}</p>
			<p class="why">{t.held(days)}</p>
			<input type="hidden" name="id" value={post.id} />
			<div class="buttons">
				{@render button('publish', t.publish, '')}
				{@render button('reject', t.reject, 'quiet danger')}
			</div>
			<p class="hint">{t.publishHint}</p>
			{@render skip()}
		</form>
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

	.buttons {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 12px;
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
