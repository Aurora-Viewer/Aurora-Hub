<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconNone from '@tabler/icons-svelte/icons/lock';
	import { blocksAddress, moderationAddress, postAddress } from '#lib/address.ts';
	import type { BlockAnswer, BlockRow, ToBlock } from '#lib/blocks.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import BlockForm from './BlockForm.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blocks);

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<BlockAnswer>();
	const answer = $derived(latest ?? form ?? undefined);
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);
	const asked = $derived(typeof data.asked === 'object' ? data.asked : undefined);
	const unblocked = $derived(answer && 'unblocked' in answer ? answer.unblocked : undefined);
	const day = (until: Date | null) => until && i18n.t.day(until, data.now);
	const nameOf = (username: string | null) => username ?? i18n.t.comments.deleted;
	const said = $derived.by(() => {
		if (!answer) return '';
		if ('blocked' in answer) {
			return t.did.blocked(answer.blocked.username, day(answer.blocked.until));
		}
		if ('unblocked' in answer) return t.did.unblocked(nameOf(answer.unblocked.username));
		return 'again' in answer ? t.did.again(nameOf(answer.again.username)) : '';
	});
	/** What is wrong with the form is said in it. */
	const wrong = $derived.by(() => {
		if (why === 'late') return t.wrong.late;
		if (why === 'gone' || (!answer && data.asked === 'gone')) return t.wrong.gone;
		if (asked?.already && (why === 'already' || !answer)) return t.already(asked.username);
		return why === 'failed' && !asked ? i18n.t.comments.failed : undefined;
	});

	let result = $state<HTMLElement>();
	/** Unblocks someone, or takes that back. */
	const send: SubmitFunction =
		() =>
		async ({ result: came, update }) => {
			if (came.type === 'redirect') return update();
			const answered: BlockAnswer =
				came.type === 'success' || came.type === 'failure'
					? (came.data as BlockAnswer)
					: { why: 'failed' };
			await refreshAll();
			latest = answered;
			await tick();
			result?.focus();
		};

	/** They are in the list now, and the question is over. */
	async function blocked(answered: BlockAnswer) {
		await goto(blocksAddress(), { replace: true, reset: false, refreshAll: true });
		latest = answered;
		await tick();
		result?.focus();
	}
</script>

<svelte:head>
	<title>{t.people} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet about({ post, commentId }: Pick<BlockRow, 'post' | 'commentId'> | ToBlock)}
	{#if post}
		<a href="{postAddress(post)}{commentId ? `#comment-${String(commentId)}` : ''}">
			{commentId ? i18n.t.reporting.on(post.title) : post.title}
		</a>
	{/if}
{/snippet}

<a class="text-link back" href={moderationAddress()}>
	<IconBack size={20} aria-hidden="true" />{i18n.t.teamPages.moderation}
</a>
<h1>{t.people}</h1>
<p class="intro">{t.intro}</p>

<div class="result" class:wrong bind:this={result} tabindex="-1">
	<p role="status">
		{#if said}<IconDone size={20} aria-hidden="true" /><span>{said}</span>{/if}
	</p>
	{#if unblocked}
		<form method="POST" action="?/again" use:enhance={send}>
			<input type="hidden" name="id" value={unblocked.id} />
			<button class="text-link">{i18n.t.moderation.undo}</button>
		</form>
	{/if}
	{#if wrong}
		<p role="alert"><IconAlert size={20} aria-hidden="true" /><span>{wrong}</span></p>
	{/if}
</div>

{#if asked && !asked.already}
	<section class="ask" aria-labelledby="ask-title">
		<Photo username={asked.username} photo={asked.photo} />
		<div class="text">
			<h2 id="ask-title">{t.ask(asked.username)}</h2>
			<p class="about">{@render about(asked)}</p>
			<BlockForm {asked} refused={form} ondone={blocked} />
		</div>
	</section>
{/if}

{#if data.blocks.length > 0}
	<ul>
		{#each data.blocks as block (block.id)}
			<li>
				<Photo username={block.username} photo={block.photo} />
				<div class="text">
					<h2>{nameOf(block.username)}</h2>
					<p class="why">
						<strong>{i18n.t.reporting.faults[block.fault]}</strong>
						{#if block.words}<span>{block.words}</span>{/if}
					</p>
					<MetaLine>
						<span>{t.until(day(block.until))}</span>
						<span>{t.by(block.by, i18n.t.ago(block.createdAt, data.now))}</span>
						{#if block.post}<span>{@render about(block)}</span>{/if}
					</MetaLine>
				</div>
				<form method="POST" action="?/unblock" use:enhance={send}>
					<input type="hidden" name="id" value={block.id} />
					<button class="button quiet" aria-label={t.unblockOne(nameOf(block.username))}>
						{t.unblock}
					</button>
				</form>
			</li>
		{/each}
	</ul>
{:else if !asked}
	<EmptyList icon={IconNone} title={t.none} text={t.noneHint} />
{/if}

<style>
	.back {
		margin-top: -16px;
	}

	.intro {
		max-width: 720px;
		margin-top: 8px;
		color: var(--text-2);
	}

	.result {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		min-height: 44px;
		margin-block: 12px;
	}

	.result:focus-visible {
		outline: none;
	}

	.result p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.result p > :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--success);
	}

	.result.wrong [role='alert'],
	.result.wrong [role='alert'] > :global(svg) {
		color: var(--danger);
	}

	.ask {
		display: flex;
		gap: 16px;
		margin-bottom: 24px;
		padding: 28px 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	.about {
		margin-bottom: 20px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
		overflow-wrap: anywhere;
	}

	li {
		display: flex;
		align-items: center;
		gap: 16px;
		padding-block: 16px;
	}

	li > :global(:first-child) {
		align-self: flex-start;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	h2 {
		overflow-wrap: anywhere;
	}

	li h2 {
		font-size: 17px;
		line-height: 26px;
	}

	.why {
		font-size: 16px;
		line-height: 24px;
		overflow-wrap: anywhere;
	}

	.why strong {
		font-weight: 600;
	}

	.why span {
		color: var(--text-2);
	}

	.why span::before {
		content: '· ' / '';
	}

	@media (max-width: 700px) {
		.ask {
			flex-direction: column;
			padding: 20px 16px;
		}

		li {
			flex-wrap: wrap;
		}

		li .text {
			flex-basis: calc(100% - 56px);
		}

		li form {
			margin-left: 56px;
		}
	}
</style>
