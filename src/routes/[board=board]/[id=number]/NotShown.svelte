<script lang="ts">
	import IconRejected from '@tabler/icons-svelte/icons/eye-off';
	import IconHeld from '@tabler/icons-svelte/icons/hourglass';
	import { enhance } from '$app/forms';
	import { blocksAddress, moderationAddress } from '#lib/address.ts';
	import type { Answer, Hidden } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { mayBlock, mayHide, type Reader } from '#lib/moderation.ts';
	import { can } from '#lib/roles.ts';
	import { stay } from '#lib/stay.ts';
	import { focusOn } from './hiding.ts';

	// Why nobody else sees this post, for its author and for the moderators.
	interface Props {
		why: Exclude<Hidden, 'merged'>;
		/** `justHid`: whoever reads this hid it a moment ago. */
		post: {
			id: number;
			author: string | null;
			mine: boolean;
			fromTeam: boolean;
			justHid: boolean;
		};
		who: Reader | undefined;
		ondone: (answer: Answer | undefined) => void;
	}
	let { why, post, who, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
	const Icon = $derived(why === 'held' ? IconHeld : IconRejected);

	function published(answer: Answer | undefined) {
		ondone(answer);
		void focusOn('hide-post');
	}
</script>

<section aria-labelledby="not-shown">
	<h2 id="not-shown" tabindex="-1"><Icon size={22} aria-hidden="true" />{t[why].title}</h2>
	<p>{post.mine ? t[why].mine : t[why].theirs}</p>
	{#if why === 'held' && can(who, 'moderation')}
		<a class="text-link" href={moderationAddress()}>{t.held.open}</a>
	{:else if why === 'rejected' && mayHide(who, post)}
		<div class="then">
			<form method="POST" action="?/publish" use:enhance={stay(published)}>
				<button class="text-link">
					{post.justHid ? i18n.t.moderation.undo : i18n.t.hiding.publish}
				</button>
			</form>
			{#if post.author && mayBlock(who, post)}
				<a class="text-link" href={blocksAddress({ post: post.id })}>
					{i18n.t.blocks.block(post.author)}
				</a>
			{/if}
		</div>
	{/if}
</section>

<style>
	section {
		margin-block: 28px 4px;
		padding: 20px 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 19px;
		line-height: 28px;
	}

	h2:focus-visible {
		outline: none;
	}

	h2 > :global(svg) {
		color: var(--amber);
	}

	p {
		max-width: 720px;
		margin-top: 4px;
		color: var(--text-2);
	}

	/* Its words start where those above do. */
	.then {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
		margin-left: -4px;
	}
</style>
