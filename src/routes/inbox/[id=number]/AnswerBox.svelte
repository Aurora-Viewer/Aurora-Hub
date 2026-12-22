<script lang="ts">
	import { untrack } from 'svelte';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconNote from '@tabler/icons-svelte/icons/lock';
	import { repliesAddress } from '#lib/address.ts';
	import Popup from '#lib/components/Popup.svelte';
	import ReplyBox from '#lib/components/ReplyBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import {
		replyFor,
		type MessageRefused,
		type RequestAnswer,
		type SavedReply
	} from '#lib/requests.ts';
	import type { AnsweringBox } from '#lib/writing/box.ts';
	import { plainText } from '#lib/writing/written.ts';

	// Where the team answers, or leaves a note for itself.
	interface Props {
		action: string;
		/** Whoever wrote the request. */
		author: string;
		replies: SavedReply[];
		refused: MessageRefused | undefined;
		ondone: (answer: RequestAnswer) => void;
	}
	let { action, author, replies, refused, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.inbox);

	let as = $state<'reply' | 'note'>(untrack(() => (refused?.note ? 'note' : 'reply')));
	const note = $derived(as === 'note');
	let box: AnsweringBox;
	let menu: { close: () => void };

	export function focus() {
		box.focus();
	}
	function use({ text }: SavedReply) {
		menu.close();
		as = 'reply';
		box.add(replyFor(text, author));
	}
</script>

<div class="whole" class:note>
	<ReplyBox
		bind:this={box}
		{action}
		label={note ? t.note : t.answer}
		placeholder={note ? t.noteExample : t.answerExample(author)}
		send={note ? t.addNote : i18n.t.requests.send}
		{refused}
		ondone={(answer: RequestAnswer) => {
			as = 'reply';
			ondone(answer);
		}}
	>
		{#snippet tools()}
			<div class="tools">
				<fieldset>
					<legend class="read-out">{t.as}</legend>
					<label>
						<input class="read-out" type="radio" name="as" value="reply" bind:group={as} />
						{t.answer}
					</label>
					<label>
						<input
							class="read-out"
							type="radio"
							name="as"
							value="note"
							bind:group={as}
							aria-describedby="note-hint"
						/>
						{t.note}
					</label>
				</fieldset>
				<p id="note-hint" class="hint">
					<IconNote size={16} aria-hidden="true" />{t.noteHint}
				</p>
				<div class="saved">
					<Popup bind:this={menu} id="saved-replies" width={360} sheet>
						{#snippet face()}
							<span class="face">
								{i18n.t.savedReplies.title}<IconDown size={20} aria-hidden="true" />
							</span>
						{/snippet}
						{#if replies.length === 0}<p class="none">{i18n.t.savedReplies.none}</p>{/if}
						{#each replies as reply (reply.id)}
							<button type="button" class="menu-row" onclick={() => use(reply)}>
								<span>
									<strong>{reply.name}</strong>
									<span>{plainText(replyFor(reply.text, author))}</span>
								</span>
							</button>
						{/each}
						<a class="menu-row manage" href={repliesAddress(replies.length ? undefined : 'new')}>
							{replies.length ? i18n.t.savedReplies.manage : i18n.t.savedReplies.add}
						</a>
					</Popup>
				</div>
			</div>
		{/snippet}
	</ReplyBox>
</div>

<style>
	.whole {
		padding-top: 20px;
		border-top: 1px solid var(--divider);
	}

	.tools {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
	}

	fieldset {
		display: flex;
		gap: 4px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	label {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 14px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	label:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	label:has(:checked) {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	label:has([value='note']:checked) {
		background: var(--amber-soft);
		color: var(--amber);
	}

	label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.hint {
		display: none;
		align-items: center;
		gap: 6px;
		color: var(--amber);
		font-size: 15px;
		line-height: 22px;
	}

	.tools:has([value='note']:checked) .hint {
		display: flex;
	}

	/* Those are answers. */
	.tools:has([value='note']:checked) .saved {
		display: none;
	}

	/* What the box is for shows on it too. */
	.note :global(.editor) {
		border-color: var(--amber);
	}

	.saved {
		margin-left: auto;
	}

	.face {
		display: flex;
		align-items: center;
		gap: 6px;
		padding-left: 10px;
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	/* On a phone it is as wide as the box, on the same background. */
	@media (max-width: 699.98px) {
		.saved :global(.panel) {
			border-width: 1px;
			border-radius: var(--radius-card);
		}
	}

	.none {
		padding: 10px 12px;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	.menu-row {
		padding-block: 8px;
		text-align: left;
	}

	.menu-row > span {
		min-width: 0;
		display: flex;
		flex-direction: column;
	}

	.menu-row strong {
		color: var(--text);
		font-weight: 600;
	}

	.menu-row > span > span {
		overflow: hidden;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		font-weight: 400;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.manage:not(:first-child) {
		margin-top: 8px;
		border-top: 1px solid var(--divider);
		border-radius: 0 0 var(--radius) var(--radius);
	}
</style>
