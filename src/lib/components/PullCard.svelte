<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Pull } from '#lib/pulls.ts';
	import type { Block } from '#lib/writing/written.ts';
	import MetaLine from './MetaLine.svelte';
	import WrittenText from './WrittenText.svelte';

	// One pull request: what it is about on the left, what to do on the right.
	interface Props {
		pull: Pick<Pull, 'title' | 'review'>;
		/** What the review says, ready to show. */
		words: Block[] | undefined;
		now: Date;
		heading?: HTMLElement | undefined;
		/** A few short facts. */
		facts: Snippet;
		/** What its author says to the team. */
		message?: string | null | undefined;
		children: Snippet;
	}
	let { pull, words, now, heading = $bindable(), facts, message, children }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.pulls);
</script>

<section aria-labelledby="pull-title">
	<div class="about">
		<h2 id="pull-title" bind:this={heading} tabindex="-1">{pull.title}</h2>
		<MetaLine>{@render facts()}</MetaLine>
		{#if message}<p class="message">{message}</p>{/if}
		{#if pull.review}
			{@const { what, by, at } = pull.review}
			<figure>
				<figcaption>
					<strong>{t.said[what](by ?? t.someone)}</strong>
					<time datetime={at.toISOString()}>{i18n.t.ago(at, now)}</time>
				</figcaption>
				{#if words && words.length > 0}
					<blockquote><WrittenText text={words} /></blockquote>
				{/if}
			</figure>
		{/if}
	</div>
	<div class="decision">{@render children()}</div>
</section>

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.about,
	.decision {
		min-width: 0;
		padding: 28px 32px;
	}

	.decision {
		display: flex;
		flex-direction: column;
		gap: 8px;
		border-left: 1px solid var(--divider);
	}

	h2 {
		overflow-wrap: anywhere;
	}

	h2:focus-visible {
		outline: none;
	}

	.message {
		margin-top: 20px;
		font-size: 17px;
		line-height: 26px;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	figure {
		margin: 24px 0 0;
		padding: 16px 20px;
		border-radius: var(--radius);
		background: var(--surface-2);
	}

	figcaption {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 12px;
		font-size: 15px;
		line-height: 22px;
	}

	time {
		color: var(--text-3);
		font-size: 14px;
	}

	blockquote {
		margin: 8px 0 0;
		overflow-wrap: anywhere;
	}

	@media (max-width: 1000px) {
		section {
			grid-template-columns: minmax(0, 1fr);
		}

		.decision {
			border-top: 1px solid var(--divider);
			border-left: 0;
		}
	}

	@media (max-width: 700px) {
		.about,
		.decision {
			padding: 20px 16px;
		}
	}
</style>
