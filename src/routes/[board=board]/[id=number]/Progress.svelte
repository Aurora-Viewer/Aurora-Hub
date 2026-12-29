<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/check';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconUser from '@tabler/icons-svelte/icons/user';
	import type { Kind, Status } from '#lib/board.ts';
	import { LOOKS } from '#lib/components/looks.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { updatesOf, wayOf, type Step } from '#lib/progress.ts';

	// Where a post is on its way, in plain words (docs/SPEC.md, 5.5 and 5.7). On a phone, and for the
	// team, whose own part says the status, the steps are folded. What the team said last is never.
	interface Props {
		post: {
			kind: Kind;
			status: Status;
			releasedIn: string | null;
			createdAt: Date;
			progress: Step[];
			/** Who works on it. */
			holder: string | undefined;
		};
		now: Date;
		/** The team's part is on the page too. */
		staff: boolean;
	}
	let { post, now, staff }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.progress);

	const way = $derived(wayOf(post));
	const here = $derived(way.find((part) => part.is === 'now'));
	const newest = $derived(post.progress.findLast((step) => step.status !== null));
	const { latest, earlier } = $derived(updatesOf(post));
	let open = $state(false);
</script>

{#snippet day(at: Date)}
	<time datetime={at.toISOString()}>{i18n.t.day(at, now)}</time>
{/snippet}
{#snippet words(step: Step)}
	<p>{step.mark ? t.marks(post.kind, step.mark) : step.text}</p>
{/snippet}

<section aria-label={t.title} class:staff class:open>
	{#if post.status === 'declined'}
		<div class="declined">
			<MetaLine>
				<StatusLabel {post} />
				<span>{i18n.t.comments.team}</span>
				{#if newest}{@render day(newest.at)}{/if}
			</MetaLine>
			<p>{newest?.text}</p>
			{#if latest}{@render words(latest)}{/if}
		</div>
	{:else}
		<h2>
			<span class="title">{t.title}</span>
			<button
				type="button"
				aria-expanded={open}
				aria-controls="post-steps"
				onclick={() => (open = !open)}
			>
				<span class="name">{t.title}</span>
				<span class="state">
					<StatusLabel {post} />
					{#if here?.at}<span class="since">{t.since(i18n.t.day(here.at, now))}</span>{/if}
				</span>
				<IconChevron size={20} aria-hidden="true" />
			</button>
		</h2>
		<ol id="post-steps">
			{#each way as part (part.status)}
				{@const isHere = part.is === 'now'}
				{@const Icon = isHere ? LOOKS[part.status].icon : IconCheck}
				<li
					class={part.is}
					style:--look={LOOKS[part.status].color}
					aria-current={isHere ? 'step' : undefined}
				>
					<span class="dot" aria-hidden="true">
						{#if part.is !== 'next'}<Icon size={15} stroke={2.4} />{/if}
					</span>
					<div class="part">
						<span>
							{isHere
								? i18n.t.status(post.kind, part.status, post.releasedIn)
								: t.parts(post.kind, part.status)}
						</span>
						{#if part.at}{@render day(part.at)}{/if}
					</div>
					{#if isHere && latest}
						<div class="news">
							{@render words(latest)}
							{#if !part.at || i18n.t.day(part.at, now) !== i18n.t.day(latest.at, now)}
								{@render day(latest.at)}
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}

	{#if post.holder && !staff}
		<p class="holder">
			<IconUser size={20} aria-hidden="true" />{i18n.t.work.on(post.holder, post.status)}
		</p>
	{/if}
	{#if post.status === 'released'}
		<a class="text-link" href="https://aurora-viewer.org/download/">{t.howToUpdate}</a>
	{/if}
	{#if earlier.length > 0}
		<details>
			<summary>{t.earlier}<IconChevron size={20} aria-hidden="true" /></summary>
			<ul>
				{#each earlier.toReversed() as step (step.id)}
					<li>{@render words(step)}{@render day(step.at)}</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	h2 {
		font-size: 19px;
		line-height: 28px;
	}

	button {
		width: 100%;
		display: none;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 0;
		border: 0;
		background: transparent;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	button > :global(svg),
	summary > :global(svg) {
		color: var(--text-3);
		transition: rotate 0.12s;
	}

	[aria-expanded='true'] > :global(svg),
	details[open] summary > :global(svg) {
		rotate: 180deg;
	}

	.state {
		display: none;
		flex-wrap: wrap;
		gap: 0 10px;
		font-size: 16px;
		line-height: 24px;
	}

	.since {
		color: var(--text-3);
		font-size: 15px;
		font-weight: 400;
	}

	ol {
		margin-top: 16px;
	}

	ol li {
		position: relative;
		min-height: 42px;
		padding: 2px 0 14px 40px;
		color: var(--text-3);
		font-size: 16px;
		line-height: 22px;
		font-weight: 600;
	}

	ol li:last-child {
		min-height: 26px;
		padding-bottom: 0;
	}

	/* From one dot to the next. */
	ol li:not(:last-child)::before {
		content: '';
		position: absolute;
		inset: 26px auto 0 12px;
		width: 2px;
		background: var(--border);
	}

	.done {
		color: var(--text-2);
	}

	ol .done::before {
		background: var(--primary);
	}

	.now {
		color: var(--look);
	}

	.dot {
		position: absolute;
		top: 0;
		left: 0;
		width: 26px;
		height: 26px;
		display: grid;
		place-items: center;
		border: 2px solid var(--border);
		border-radius: 50%;
	}

	.done .dot {
		border-color: var(--primary);
		background: var(--primary);
		color: var(--on-primary);
	}

	.now .dot {
		border-color: var(--look);
	}

	.part {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}

	time {
		color: var(--text-3);
		font-size: 14px;
		font-weight: 400;
		white-space: nowrap;
	}

	.news,
	.holder,
	.declined,
	details {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 400;
		overflow-wrap: anywhere;
	}

	.news {
		margin-top: 4px;
	}

	.declined {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.declined p {
		color: var(--text);
	}

	.holder {
		display: flex;
		gap: 10px;
		margin-top: 16px;
	}

	.holder > :global(svg) {
		margin-top: 1px;
		color: var(--text-3);
	}

	section > .text-link {
		margin-top: 8px;
	}

	details {
		margin-top: 8px;
	}

	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 44px;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover {
		color: var(--text);
	}

	ul {
		display: grid;
		gap: 12px;
	}

	/* For the team: one line, and under it what the team said last. */
	@media (scripting: enabled) and (min-width: 1000px) {
		.staff button {
			display: flex;
			margin-block: -8px;
			min-height: 44px;
			color: var(--text-2);
			font-size: 15px;
			line-height: 22px;
		}

		.staff .title,
		.staff:not(.open) details,
		.staff:not(.open) ol li:not(.now),
		.staff:not(.open) .now > :not(.news),
		.staff:not(.open) .now::before {
			display: none;
		}

		.staff:not(.open) ol {
			margin-top: 0;
		}

		.staff:not(.open) .now {
			min-height: 0;
			padding: 0;
		}

		.staff:not(.open) .news {
			margin-top: 12px;
		}
	}

	/* On a phone: the status and since when. */
	@media (scripting: enabled) and (max-width: 999.98px) {
		button {
			display: flex;
			min-height: 52px;
			padding-block: 12px;
		}

		.title,
		.name,
		section:not(.open) .declined ~ details,
		section:not(.open) ol ~ details,
		section:not(.open) ol li:not(.now),
		section:not(.open) .now > :not(.news),
		section:not(.open) .now::before {
			display: none;
		}

		.state {
			display: flex;
		}

		ol {
			margin-top: 4px;
		}

		section:not(.open) ol {
			margin-top: 0;
		}

		section:not(.open) .now {
			min-height: 0;
			padding: 0;
		}

		section:not(.open) .news {
			margin-top: 0;
			padding-bottom: 14px;
		}

		.holder {
			margin-top: 0;
			padding-bottom: 14px;
		}

		.open :is(ol, .declined) {
			padding-bottom: 18px;
		}

		section > .text-link,
		details {
			margin-top: 0;
		}
	}

	@media (max-width: 999.98px) {
		.declined {
			padding-block: 14px;
		}
	}

	@media (scripting: none) and (max-width: 999.98px) {
		section {
			padding-block: 14px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button > :global(svg),
		summary > :global(svg) {
			transition: none;
		}
	}
</style>
