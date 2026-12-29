<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import IconUp from '@tabler/icons-svelte/icons/chevron-up';
	import { postAddress, signInFor } from '#lib/address.ts';
	import type { Answer, Kind } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { stay } from '#lib/stay.ts';

	// "Me too" and "I want this". A visitor goes to Sign in, then comes back to the post. While the
	// hub is read-only, it is a number.
	interface Props {
		post: { id: number; kind: Kind; votes: number; voted: boolean };
		describedby: string;
		ondone?: (answer: Answer | undefined) => void;
		/** On the page of the post: its words are beside the number. */
		wide?: boolean;
		/** Something else on the page matters more. */
		calm?: boolean;
	}
	let { post, describedby, ondone, wide = false, calm = false }: Props = $props();
	const i18n = getI18n();
	const address = $derived(postAddress(post));
</script>

{#snippet face()}
	<IconUp size={20} stroke={2.4} aria-hidden="true" />
	{#if wide}<b>{i18n.t.post.voteWord[post.kind]}</b>{/if}
	<span>{post.votes}</span>
{/snippet}

{#if page.data.readOnly}
	<p class="vote box" class:mine={post.voted} class:wide>
		<span class="face" aria-hidden="true">{@render face()}</span>
		<span class="read-out">{i18n.t.post.vote[post.kind](post.votes)}</span>
	</p>
{:else if page.data.person}
	<!-- From a list too: the vote is counted where the person is. -->
	<form class="vote" class:wide method="POST" action="{address}?/vote" use:enhance={stay(ondone)}>
		<input type="hidden" name="wanted" value={post.voted ? 'no' : 'yes'} />
		<button
			class="box"
			class:main={wide && !calm}
			aria-pressed={post.voted}
			aria-label={i18n.t.post.vote[post.kind](post.votes)}
			aria-describedby={describedby}
		>
			{@render face()}
		</button>
	</form>
{:else}
	<a
		class="vote box"
		class:wide
		class:main={wide && !calm}
		href={signInFor(post, 'vote')}
		aria-label={i18n.t.post.voteToSignIn[post.kind](post.votes)}
		aria-describedby={describedby}
	>
		{@render face()}
	</a>
{/if}

<style>
	.vote {
		position: relative;
		flex: none;
	}

	.box {
		width: 56px;
		height: 64px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		padding: 0;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
		cursor: pointer;
	}

	p.box {
		border-color: transparent;
		cursor: default;
	}

	.box:not(p):hover {
		border-color: var(--border-hover);
		background: var(--surface-2-hover);
		text-decoration: none;
	}

	.box.mine,
	.box[aria-pressed='true'] {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.face {
		display: contents;
	}

	span {
		line-height: 22px;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}

	/* As wide as its place, and in one line. */
	.wide {
		flex: 1;
		min-width: 0;
	}

	.wide.box,
	.wide > .box {
		width: 100%;
		height: 52px;
		flex-direction: row;
		justify-content: flex-start;
		gap: 10px;
		padding-inline: 18px;
	}

	b {
		font-weight: 600;
	}

	.wide span:not(.face) {
		margin-left: auto;
		font-size: 19px;
	}

	.main:not([aria-pressed='true']) {
		border-color: transparent;
		background: var(--primary);
		color: var(--on-primary);
	}

	.main:not([aria-pressed='true']):hover {
		border-color: transparent;
		background: var(--primary-hover);
	}
</style>
