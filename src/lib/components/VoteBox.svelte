<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import IconUp from '@tabler/icons-svelte/icons/chevron-up';
	import { signInAddress } from '#lib/address.ts';
	import { boardOf, type Kind } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// "Me too" and "I want this". A visitor goes to Sign in, then comes back to the post.
	interface Props {
		post: { id: number; kind: Kind; votes: number; voted: boolean };
		describedby: string;
	}
	let { post, describedby }: Props = $props();
	const i18n = getI18n();
	const address = $derived(
		resolve('/[board=board]/[id=number]', { board: boardOf(post.kind), id: post.id })
	);
</script>

{#snippet face()}
	<IconUp size={20} stroke={2.4} aria-hidden="true" />
	<span>{post.votes}</span>
{/snippet}

{#if page.data.person}
	<form
		class="vote"
		method="POST"
		action="{address}?/vote"
		use:enhance={() =>
			({ result, update }) =>
				// From a list too: the vote is counted where the person is.
				result.type === 'success' ? refreshAll() : update()}
	>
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
		href={signInAddress(address, true)}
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

	.box:hover {
		border-color: var(--border-hover);
		background: var(--surface-2-hover);
		text-decoration: none;
	}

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
