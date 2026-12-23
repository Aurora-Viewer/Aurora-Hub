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
	}
	let { post, describedby, ondone }: Props = $props();
	const i18n = getI18n();
	const address = $derived(postAddress(post));
</script>

{#snippet face()}
	<IconUp size={20} stroke={2.4} aria-hidden="true" />
	<span>{post.votes}</span>
{/snippet}

{#if page.data.readOnly}
	<p class="vote box" class:mine={post.voted}>
		<IconUp size={20} stroke={2.4} aria-hidden="true" />
		<span aria-hidden="true">{post.votes}</span>
		<span class="read-out">{i18n.t.post.vote[post.kind](post.votes)}</span>
	</p>
{:else if page.data.person}
	<!-- From a list too: the vote is counted where the person is. -->
	<form class="vote" method="POST" action="{address}?/vote" use:enhance={stay(ondone)}>
		<input type="hidden" name="wanted" value={post.voted ? 'no' : 'yes'} />
		<button
			class="box"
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

	span {
		line-height: 22px;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}
</style>
