<script lang="ts">
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconMessage from '@tabler/icons-svelte/icons/message';
	import IconUser from '@tabler/icons-svelte/icons/user';
	import type { Kind, Source, Status } from '#lib/board.ts';
	import { LOOKS } from '#lib/components/looks.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { updatesOf, wayOf, type Step } from '#lib/progress.ts';

	// Where a post is on its way, in plain words (docs/SPEC.md, 5.5 and 5.7).
	interface Props {
		post: {
			kind: Kind;
			status: Status;
			releasedIn: string | null;
			createdAt: Date;
			/** The board before the hub it was on. */
			from: Source | null;
			progress: Step[];
			/** Who works on it. */
			holder: string | undefined;
		};
		now: Date;
	}
	let { post, now }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.progress);

	const way = $derived(wayOf(post));
	const here = $derived(way.find((part) => part.is === 'now'));
	const newest = $derived(post.progress.findLast((step) => step.status !== null));
	const { latest } = $derived(updatesOf(post));
</script>

{#snippet day(at: Date)}
	<time datetime={at.toISOString()}>{i18n.t.day(at, now)}</time>
{/snippet}

<section aria-label={t.title}>
	{#if post.status === 'declined'}
		<MetaLine>
			<StatusLabel {post} />
			<span>{i18n.t.comments.team}</span>
			{#if newest}{@render day(newest.at)}{/if}
		</MetaLine>
		<p class="why-not">{newest?.text}</p>
	{:else}
		<ol class="way">
			{#each way as part (part.status)}
				<li class={part.is} aria-current={part.is === 'now' ? 'step' : undefined}>
					<span class="part">
						{#if part.is === 'now'}
							<StatusLabel {post} />
						{:else}
							{t.parts(post.kind, part.status)}
						{/if}
						{#if part.at}{@render day(part.at)}{/if}
					</span>
				</li>
			{/each}
		</ol>
		<!-- On a phone, the bar has no room for words. -->
		<p class="here" aria-hidden="true">
			<StatusLabel {post} />
			{#if here?.at}<span>{t.since(i18n.t.day(here.at, now))}</span>{/if}
		</p>
	{/if}

	{#if post.holder}
		<p class="holder">
			<IconUser size={20} aria-hidden="true" />{i18n.t.work.on(post.holder, post.status)}
		</p>
	{/if}
	{#if latest}
		<div class="update">
			<IconMessage size={20} aria-hidden="true" />
			<div>
				<p>{latest.mark ? t.marks(post.kind, latest.mark) : latest.text}</p>
				<MetaLine>
					<span>{i18n.t.comments.team}</span>
					{@render day(latest.at)}
				</MetaLine>
			</div>
		</div>
	{/if}
	{#if post.status === 'released'}
		<a class="text-link" href="https://aurora-viewer.org/download/">{t.howToUpdate}</a>
	{/if}

	{#if post.progress.length > 0}
		<details>
			<summary>{t.all}<IconChevron size={20} aria-hidden="true" /></summary>
			<ol class="steps">
				<li>
					{@render icon('new')}
					<p>
						{post.from ? t.brought(post.kind, post.from) : t.reached(post.kind, 'new', null)}
					</p>
					{@render day(post.createdAt)}
				</li>
				{#each post.progress as step (step.id)}
					<li class:current={step === newest}>
						{@render icon(step.status)}
						<p>
							{#if step.mark}
								{t.marks(post.kind, step.mark)}
							{:else}
								{step.status ? t.reached(post.kind, step.status, step.releasedIn) : step.text}
							{/if}
							{#if step.status && step.text}<span class="said">{step.text}</span>{/if}
						</p>
						{@render day(step.at)}
					</li>
				{/each}
				{#if post.status !== 'declined'}
					{#each way.filter((part) => part.is === 'next') as part (part.status)}
						<li class="to-come">
							{@render icon(part.status)}
							<p>{t.ahead(post.kind, part.status)}</p>
						</li>
					{/each}
				{/if}
			</ol>
		</details>
	{/if}
</section>

{#snippet icon(status: Status | null)}
	{@const Icon = status ? LOOKS[status].icon : IconMessage}
	<Icon size={20} aria-hidden="true" color={status ? LOOKS[status].color : undefined} />
{/snippet}

<style>
	section {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
	}

	.way {
		width: 100%;
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 6px;
	}

	.way li::before {
		content: '';
		display: block;
		height: 6px;
		border-radius: var(--radius);
		background: var(--surface-2-hover);
	}

	.way .done::before {
		background: var(--primary);
	}

	.way .now::before {
		background: var(--violet);
	}

	.part {
		display: flex;
		flex-direction: column;
		margin-top: 8px;
		color: var(--text-2);
		font-size: 14px;
		line-height: 20px;
	}

	.next .part {
		color: var(--text-3);
	}

	time {
		color: var(--text-3);
		font-size: 14px;
		white-space: nowrap;
	}

	.here {
		display: none;
		flex-wrap: wrap;
		gap: 0 10px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.holder {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		overflow-wrap: anywhere;
	}

	.why-not {
		max-width: 720px;
		overflow-wrap: anywhere;
	}

	.update {
		display: flex;
		gap: 10px;
		max-width: 720px;
	}

	.holder > :global(svg),
	.update > :global(svg) {
		margin-top: 3px;
		color: var(--text-3);
	}

	.update p {
		overflow-wrap: anywhere;
	}

	details {
		width: 100%;
	}

	summary {
		width: fit-content;
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		margin-block: -8px;
		color: var(--teal);
		font-size: 16px;
		font-weight: 600;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	summary > :global(svg) {
		transition: transform 0.12s;
	}

	details[open] > summary > :global(svg) {
		transform: rotate(180deg);
	}

	.steps {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 16px;
	}

	.steps li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: 12px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.steps .current {
		color: var(--text);
		font-weight: 600;
	}

	.steps .to-come {
		color: var(--text-3);
	}

	.steps .to-come > :global(svg) {
		color: var(--text-3);
		stroke: currentColor;
	}

	.steps time {
		font-weight: 400;
	}

	.said {
		display: block;
		color: var(--text-2);
		font-weight: 400;
	}

	@media (max-width: 700px) {
		.here {
			display: flex;
		}

		/* Still read out, part by part. */
		.part {
			position: absolute;
			width: 1px;
			height: 1px;
			margin: 0;
			padding: 0;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
