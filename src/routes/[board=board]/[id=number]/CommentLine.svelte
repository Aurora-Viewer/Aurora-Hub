<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconHide from '@tabler/icons-svelte/icons/eye-off';
	import IconFlag from '@tabler/icons-svelte/icons/flag';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconThumb from '@tabler/icons-svelte/icons/thumb-up';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import { blocksAddress } from '#lib/address.ts';
	import type { Answer, CommentRow, Kind } from '#lib/board.ts';
	import Asking from '#lib/components/Asking.svelte';
	import Bubble from '#lib/components/Bubble.svelte';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import FoldedBubble from '#lib/components/FoldedBubble.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { mayBlock, mayHide, mayReport, type Reader } from '#lib/moderation.ts';
	import { whoSaid } from '#lib/signed.ts';
	import { stay } from '#lib/stay.ts';
	import type { ActionData } from './$types';
	import { askAddress, bring, leave, readAsked } from './hiding.ts';
	import Report from './Report.svelte';

	interface Props {
		post: { id: number; kind: Kind };
		comment: CommentRow;
		/** It is the team's question. */
		asked?: boolean;
		/** It answers one. */
		answer?: boolean;
		/** Whoever reads this can say that this answer helps. */
		judge?: boolean;
		/** Nobody for a visitor. */
		who: Reader | undefined;
		now: Date;
		ondone: (answer: Answer | undefined) => void;
	}
	let {
		post,
		comment,
		asked = false,
		answer = false,
		judge = false,
		who,
		now,
		ondone
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.comments);

	let whole = $state<HTMLDivElement>();
	let editing = $state(false);

	/** The button that was pressed is gone: the one that takes its place gets the focus. */
	async function focusOn(what: string) {
		await tick();
		whole?.querySelector<HTMLElement>(what)?.focus();
	}
	/** Does it here, says it, then moves on to that button. */
	const then = (what: string) =>
		stay((answer) => {
			ondone(answer);
			void focusOn(what);
		});
	function edit() {
		editing = true;
	}
	async function stop() {
		editing = false;
		await focusOn('.edit');
	}

	const mayHideIt = $derived(!asked && mayHide(who, comment));
	const hiding = $derived(mayHideIt && !comment.hidden && readAsked() === comment.id);
	const mayReportIt = $derived(
		!asked && !comment.hidden && !comment.reported && !page.data.blocked && mayReport(who, comment)
	);
	const reporting = $derived(mayReportIt && readAsked('report') === comment.id);
	/** It stays there, on one line that opens. */
	const folded = $derived(!!comment.hidden && !comment.mine);
	/** What the icons at the end of its first line do. */
	const may = $derived.by(() => {
		if (comment.mine) return editing ? undefined : 'change';
		if (mayHideIt && !comment.hidden && !hiding) return 'hide';
		return mayReportIt && !reporting ? 'report' : undefined;
	});
	/** The question of who hides it can also remove the photo. Then it is still there. */
	const hide: SubmitFunction = (input) =>
		input.action.search === '?/removePhoto'
			? then('.asking')(input)
			: stay(
					(answer) => {
						ondone(answer);
						void focusOn('.undo');
					},
					() => bring(post)
				)(input);
</script>

<div bind:this={whole} class="whole">
	{#if comment.removed}
		<FoldedBubble plain={answer}>
			<p id="removed-{comment.id}">{t.removed}</p>
			<form method="POST" action="?/undo" use:enhance={then('.edit')}>
				<input type="hidden" name="id" value={comment.id} />
				<button class="text-link undo" aria-describedby="removed-{comment.id}">{t.undo}</button>
			</form>
		</FoldedBubble>
	{:else if folded}
		<FoldedBubble plain={answer}>
			<details>
				<summary>
					<IconHide size={20} aria-hidden="true" />{i18n.t.hiding.hidden}
					<IconChevron size={20} aria-hidden="true" />
				</summary>
				<div class="inside">{@render line()}</div>
			</details>
			{#if comment.justHid}
				<form method="POST" action="?/showComment" use:enhance={then('.hide')}>
					<input type="hidden" name="id" value={comment.id} />
					<button class="text-link undo">{i18n.t.moderation.undo}</button>
				</form>
				{@render block(true)}
			{/if}
		</FoldedBubble>
	{:else}
		{@render line()}
	{/if}
</div>

{#snippet line()}
	<!-- The team signs with its mark alone. -->
	<Bubble
		username={comment.author}
		photo={comment.photo}
		mine={comment.mine}
		name={comment.origin === 'team' ? undefined : whoSaid(i18n.t, comment)}
		at={comment.createdAt}
		{now}
		facts={[comment.edited && t.edited, comment.via && i18n.t.agents.via(comment.via)]}
		team={comment.fromTeam}
		look={asked ? 'question' : answer || folded ? 'plain' : 'boxed'}
		{chips}
		own={may && own}
		seldom={may !== 'change'}
	>
		{#if editing}
			<CommentBox
				id="edit-{comment.id}"
				action="?/edit"
				comment={comment.id}
				label={t.edit}
				text={comment.typed}
				pictures={comment.pictures}
				focus
				send={t.save}
				sending={t.saving}
				oncancel={stop}
				ondone={(answer: Answer | undefined) => {
					ondone(answer);
					return stop();
				}}
			/>
		{:else}
			<WrittenText text={comment.written} />
			<Pictures pictures={comment.pictures} small />
			{#if comment.hidden && comment.mine}
				<p class="only"><IconHide size={20} aria-hidden="true" />{i18n.t.hiding.mine}</p>
			{:else if comment.hidden && mayHideIt && !comment.justHid}
				<div class="then">
					<form method="POST" action="?/showComment" use:enhance={then('.hide')}>
						<input type="hidden" name="id" value={comment.id} />
						<button class="text-link">{i18n.t.hiding.showAgain}</button>
					</form>
					{@render block()}
				</div>
			{:else if hiding}
				<Asking
					question={i18n.t.hiding.askComment}
					yes={i18n.t.hiding.yes}
					action="?/hideComment"
					send={hide}
					cancel={askAddress(post)}
					oncancel={() => void leave(post, comment.id)}
					besides={comment.photo ? photo : undefined}
				>
					<input type="hidden" name="id" value={comment.id} />
				</Asking>
			{:else if judge && !comment.mine && !comment.hidden}
				<form method="POST" action="?/helps" use:enhance={stay(ondone)}>
					<input type="hidden" name="id" value={comment.id} />
					<input type="hidden" name="wanted" value={comment.helped ? 'no' : 'yes'} />
					<button class="text-link">
						{#if comment.helped}
							{i18n.t.questions.notAfterAll}
						{:else}
							<IconThumb size={20} aria-hidden="true" />{i18n.t.questions.helps}
						{/if}
					</button>
				</form>
			{/if}
			{#if reporting || (comment.reported && !comment.hidden)}
				<Report
					{post}
					about={comment.id}
					reported={comment.reported}
					refused={page.form as ActionData}
					{ondone}
				/>
			{/if}
		{/if}
	</Bubble>
{/snippet}

{#snippet chips()}
	{#if comment.helped}
		<span class="chip helped">
			<IconThumb size={16} aria-hidden="true" />{i18n.t.questions.helped}
		</span>
	{/if}
{/snippet}

{#snippet own()}
	{#if may === 'change'}
		{#if !page.data.readOnly}
			<button type="button" class="edit" title={t.edit} aria-label={t.edit} onclick={edit}>
				<IconPencil size={20} aria-hidden="true" />
			</button>
		{/if}
		<form method="POST" action="?/remove" use:enhance={then('.undo')}>
			<input type="hidden" name="id" value={comment.id} />
			<button title={t.remove} aria-label={t.remove}>
				<IconTrash size={20} aria-hidden="true" />
			</button>
		</form>
	{:else if may === 'hide'}
		<a
			class="hide"
			id="hide-{comment.id}"
			title={i18n.t.hiding.comment}
			aria-label={i18n.t.hiding.comment}
			href={askAddress(post, comment.id)}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			<IconHide size={20} aria-hidden="true" />
		</a>
	{:else if may === 'report'}
		<a
			id="report-{comment.id}"
			title={i18n.t.reporting.comment}
			aria-label={i18n.t.reporting.comment}
			href={askAddress(post, { report: comment.id })}
			rel="nofollow"
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			<IconFlag size={20} aria-hidden="true" />
		</a>
	{/if}
{/snippet}

{#snippet block(alone = false)}
	{#if comment.author && mayBlock(who, comment)}
		<a class="text-link" class:alone href={blocksAddress({ comment: comment.id })}>
			{i18n.t.blocks.block(comment.author)}
		</a>
	{/if}
{/snippet}

{#snippet photo()}
	<input type="hidden" name="photo" value={comment.photo} />
	<button class="text-link" formaction="?/removePhoto" aria-describedby="photo-hint">
		{i18n.t.hiding.photo}
	</button>
	<p id="photo-hint" class="only">{i18n.t.hiding.photoHint}</p>
{/snippet}

<style>
	/* In the card of a question too, where each part is only as wide as its words. */
	.whole {
		width: 100%;
	}

	/* Its words start where those of the comment do. */
	.text-link {
		margin-left: -4px;
	}

	.then {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
	}

	.helped {
		--chip: var(--surface-2);
		--chip-text: var(--text);
	}

	.helped > :global(svg) {
		color: var(--success);
	}

	/* Alone on its line, it starts where the words above it do. */
	@media (max-width: 700px) {
		.alone {
			margin-left: 26px;
		}
	}

	details {
		flex: 1 1 210px;
		min-width: 0;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary > :global(svg:last-child) {
		margin-left: auto;
		transition: transform 0.12s;
	}

	details[open] > summary > :global(svg:last-child) {
		transform: rotate(180deg);
	}

	summary:hover {
		color: var(--text);
	}

	.inside {
		margin-block: 12px;
	}

	.only {
		display: flex;
		gap: 8px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.only > :global(svg) {
		flex: none;
		margin-top: 1px;
	}
</style>
