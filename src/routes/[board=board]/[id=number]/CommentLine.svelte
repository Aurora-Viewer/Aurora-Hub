<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconHide from '@tabler/icons-svelte/icons/eye-off';
	import IconFlag from '@tabler/icons-svelte/icons/flag';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconThumb from '@tabler/icons-svelte/icons/thumb-up';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import logo from '#lib/assets/aurora-logo.svg';
	import { blocksAddress } from '#lib/address.ts';
	import type { Answer, CommentRow, Kind } from '#lib/board.ts';
	import Asking from '#lib/components/Asking.svelte';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import Photo from '#lib/components/Photo.svelte';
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

<div
	bind:this={whole}
	class="whole"
	class:folded={comment.removed || (comment.hidden && !comment.mine)}
	class:asked
	class:answer
	class:by-team={comment.fromTeam}
>
	{#if comment.removed}
		<p id="removed-{comment.id}" class="removed">{t.removed}</p>
		<form method="POST" action="?/undo" use:enhance={then('.edit')}>
			<input type="hidden" name="id" value={comment.id} />
			<button class="text-link undo" aria-describedby="removed-{comment.id}">{t.undo}</button>
		</form>
	{:else if comment.hidden && !comment.mine}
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
			{@render block()}
		{/if}
	{:else}
		{@render line()}
	{/if}
</div>

{#snippet line()}
	{#if !asked}
		<div class="face" class:sent={comment.photo}>
			<Photo username={comment.author} photo={comment.photo} mine={comment.mine} medium={!answer} />
		</div>
	{/if}
	<div class="text">
		<div class="head">
			<p>
				{#if asked}
					<span class="chip question">
						<IconHelp size={16} aria-hidden="true" />{i18n.t.questions.title}
					</span>
				{/if}
				<!-- The team signs with its mark alone. -->
				{#if comment.origin !== 'team'}<strong>{whoSaid(i18n.t, comment)}</strong>{/if}
				{#if comment.fromTeam && !asked}
					<span class="chip"><img src={logo} alt="" width="16" height="16" />{t.team}</span>
				{/if}
				{#if comment.helped}
					<span class="chip helped">
						<IconThumb size={16} aria-hidden="true" />{i18n.t.questions.helped}
					</span>
				{/if}
				<span class="when">
					<time datetime={comment.createdAt.toISOString()}>
						{i18n.t.ago(comment.createdAt, now)}
					</time>
					{#if comment.edited}· {t.edited}{/if}
					{#if comment.via}· {i18n.t.agents.via(comment.via)}{/if}
				</span>
			</p>
			{#if comment.mine && !editing}
				<div class="own">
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
				</div>
			{:else if mayHideIt && !comment.hidden && !hiding}
				<div class="own seldom">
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
				</div>
			{:else if mayReportIt && !reporting}
				<div class="own seldom">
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
				</div>
			{/if}
		</div>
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
	</div>
{/snippet}

{#snippet block()}
	{#if comment.author && mayBlock(who, comment)}
		<a class="text-link block" href={blocksAddress({ comment: comment.id })}>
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
	.whole {
		display: flex;
		gap: 16px;
	}

	.face {
		margin-top: 14px;
	}

	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 16px 24px 20px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.text > :global(.written) {
		font-size: 18px;
		line-height: 28px;
	}

	/* The team is found at a glance. */
	.by-team .text {
		background: var(--violet-soft);
	}

	/* In the card of a question, no card of its own. */
	.asked .text,
	.answer .text,
	.folded .text {
		padding: 0;
		background: transparent;
	}

	.asked .text {
		gap: 14px;
	}

	.asked .text > :global(.written) {
		font-size: 20px;
		line-height: 30px;
		font-weight: 600;
	}

	.asked strong {
		color: var(--text-2);
		font-size: 15px;
	}

	.answer .face {
		margin-top: 0;
	}

	/* Its words start where those of the comment do. */
	.text .text-link,
	.folded .text-link {
		margin-left: -4px;
	}

	.then {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
	}

	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.head p {
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		line-height: 26px;
	}

	strong {
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.when {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 2px 10px;
		border-radius: var(--radius);
		background: var(--violet-soft);
		color: var(--violet-text);
		font-size: 14px;
		line-height: 22px;
		font-weight: 600;
	}

	.helped {
		background: var(--surface-2);
		color: var(--text);
	}

	.helped > :global(svg) {
		color: var(--success);
	}

	/* Targets of 44 px that do not push the text down. */
	.own {
		flex: none;
		display: flex;
		margin-block: -9px;
		margin-right: -12px;
	}

	.own :is(button, a) {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-3);
		cursor: pointer;
	}

	.own :is(button, a):hover {
		background: var(--surface-2);
		color: var(--text);
	}

	/* The same icon on every comment is noise: with a mouse, it is there on the one under it. */
	@media (hover: hover) {
		.whole:not(:hover, :focus-within) .seldom {
			opacity: 0;
		}
	}

	/* One line, where a comment was. Undo goes under it where there is no room beside it. */
	.folded {
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		margin-left: 64px;
		padding: 8px 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.folded.answer {
		margin-left: 0;
		padding: 0;
		background: transparent;
	}

	/* Alone on its line, it starts where the words above it do. */
	@media (max-width: 700px) {
		.folded > .block {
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
		display: flex;
		gap: 16px;
		margin-block: 12px;
	}

	.inside .face {
		margin-top: 0;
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

	.removed {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	/* The whole width is for the words. A photo goes in the box, before the name; a letter says nothing
	   more than the name. */
	@media (max-width: 700px) {
		.whole {
			position: relative;
		}

		.whole:not(.answer) > .face:not(.sent) {
			display: none;
		}

		.whole:not(.answer) > .sent {
			position: absolute;
			top: 11px;
			left: 18px;
			margin: 0;
		}

		.whole:not(.answer) > .sent > :global(span) {
			width: 28px;
			height: 28px;
		}

		.whole:not(.answer) > .sent + .text .head {
			padding-left: 40px;
		}

		.text {
			padding: 12px 18px 16px;
		}

		.text > :global(.written) {
			font-size: 17px;
			line-height: 26px;
		}

		.asked .text > :global(.written) {
			font-size: 18px;
			line-height: 27px;
		}

		.folded {
			margin-left: 0;
			padding-inline: 18px;
		}
	}
</style>
