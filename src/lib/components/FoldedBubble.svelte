<script lang="ts">
	import type { Snippet } from 'svelte';

	// One line, where a comment was: it is removed or hidden, with what can still be done beside it.
	interface Props {
		/** On a card: its box has another colour than the card. */
		onCard?: boolean;
		/** Without a box of its own: in one already. */
		plain?: boolean;
		children: Snippet;
	}
	let { onCard = false, plain = false, children }: Props = $props();
</script>

<div class="fits">
	<div class="folded" class:on-card={onCard} class:plain>{@render children()}</div>
</div>

<style>
	.fits {
		width: 100%;
		container-type: inline-size;
	}

	/* It starts where the box of a comment does. Undo goes under it where there is no room beside it. */
	.folded {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		margin-left: 64px;
		padding: 8px 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.on-card {
		background: var(--surface-2);
	}

	.folded > :global(p) {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	/* Its words start where those of the comment do. */
	.folded > :global(form > .text-link) {
		margin-left: -4px;
	}

	@container (max-width: 600px) {
		.folded {
			margin-left: 0;
			padding-inline: 18px;
		}
	}

	.plain {
		margin-left: 0;
		padding: 0;
		background: transparent;
	}
</style>
