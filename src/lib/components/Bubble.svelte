<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import logo from '#lib/assets/aurora-logo.svg';
	import { getI18n } from '#lib/i18n/context.ts';
	import Photo from './Photo.svelte';

	// What someone said, wherever they said it: under a post, in a private request, under a task, on
	// the wall of the team, about a test. Who it is, when, then their words.
	interface Props {
		/** Nothing once the account is deleted. */
		username: string | null;
		photo: string | null;
		mine: boolean;
		/** As they sign. Nothing where the mark of the team is enough. */
		name: string | undefined;
		at: Date;
		now: Date;
		/** More to say after the time, such as "edited". */
		facts?: (string | false | null | undefined)[];
		/** The team says it to residents. */
		team?: boolean;
		/** Only the team sees it. */
		note?: boolean;
		/** On a card: its box has another colour than the card. */
		onCard?: boolean;
		/** Without a box of its own: in one already, or in the card of a question, as that question. */
		look?: 'boxed' | 'plain' | 'question';
		/** After the name: each one a `chip`, violet unless it says otherwise, or a word of its own. */
		chips?: Snippet;
		/** What one can do with it, as icons at the end of the first line. */
		own?: Snippet;
		/** With a mouse, they are there on the one under it. */
		seldom?: boolean;
		children: Snippet;
	}
	let {
		username,
		photo,
		mine,
		name,
		at,
		now,
		facts = [],
		team = false,
		note = false,
		onCard = false,
		look = 'boxed',
		chips,
		own,
		seldom = false,
		children
	}: Props = $props();
	const i18n = getI18n();
	const more = $derived(
		facts
			.filter(Boolean)
			.map((fact) => `· ${String(fact)}`)
			.join(' ')
	);
</script>

<div class="fits">
	<div class="bubble {look}" class:team class:note class:on-card={onCard}>
		{#if look !== 'question'}
			<div class="face" class:sent={photo}>
				<Photo {username} {photo} {mine} medium={look === 'boxed'} />
			</div>
		{/if}
		<div class="text">
			<div class="head">
				<p>
					{#if look === 'question'}
						<span class="chip">
							<IconHelp size={16} aria-hidden="true" />{i18n.t.questions.title}
						</span>
					{/if}
					{#if name}<strong>{name}</strong>{/if}
					{#if team && look !== 'question'}
						<span class="chip">
							<img src={logo} alt="" width="16" height="16" />{i18n.t.comments.team}
						</span>
					{/if}
					{@render chips?.()}
					<span class="when">
						<time datetime={at.toISOString()}>{i18n.t.ago(at, now)}</time>
						{more}
					</span>
				</p>
				{#if own}<div class="own" class:seldom>{@render own()}</div>{/if}
			</div>
			{@render children()}
		</div>
	</div>
</div>

<style>
	/* It follows the room it has, not the window: on a phone, or in a narrow column of a large one. Its
	   width is said, because it is no longer that of its words. */
	.fits {
		width: 100%;
		container-type: inline-size;
	}

	.bubble {
		display: flex;
		gap: 16px;
	}

	.boxed > .face {
		margin-top: 14px;
	}

	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.boxed > .text {
		padding: 16px 24px 20px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.on-card > .text {
		background: var(--surface-2);
	}

	/* The team is found at a glance. */
	.team.boxed > .text {
		background: var(--violet-soft);
	}

	/* Another colour from end to end: nobody takes it for an answer. */
	.note.boxed > .text {
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--amber) 30%, transparent);
		background: color-mix(in srgb, var(--amber) 5%, transparent);
	}

	.text > :global(.written) {
		font-size: 18px;
		line-height: 28px;
	}

	.question > .text {
		gap: 14px;
	}

	.question > .text > :global(.written) {
		font-size: 20px;
		line-height: 30px;
		font-weight: 600;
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

	.question strong {
		color: var(--text-2);
		font-size: 15px;
	}

	.when {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.head p > :global(.chip) {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 2px 10px;
		border-radius: var(--radius);
		background: var(--chip, var(--violet-soft));
		color: var(--chip-text, var(--violet-text));
		font-size: 14px;
		line-height: 22px;
		font-weight: 600;
	}

	/* Targets of 44 px that do not push the text down. */
	.own {
		flex: none;
		display: flex;
		margin-block: -9px;
		margin-right: -12px;
	}

	.own :global(:is(button, a)) {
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

	.own :global(:is(button, a):hover) {
		background: var(--surface-2);
		color: var(--text);
	}

	.on-card .own :global(:is(button, a):hover) {
		background: var(--border);
	}

	/* The same icon on every comment is noise: with a mouse, it is there on the one under it. */
	@media (hover: hover) {
		.bubble:not(:hover, :focus-within) .seldom {
			opacity: 0;
		}
	}

	@media (max-width: 700px) {
		.text > :global(.written) {
			font-size: 17px;
			line-height: 26px;
		}

		.question > .text > :global(.written) {
			font-size: 18px;
			line-height: 27px;
		}
	}

	/* The whole width is for the words. A photo goes in the box, before the name; a letter says nothing
	   more than the name. */
	@container (max-width: 600px) {
		.boxed {
			position: relative;
		}

		.boxed > .face:not(.sent) {
			display: none;
		}

		.boxed > .sent {
			position: absolute;
			top: 11px;
			left: 18px;
			margin: 0;
		}

		.boxed > .sent > :global(span) {
			width: 28px;
			height: 28px;
		}

		.boxed > .sent + .text .head {
			padding-left: 40px;
		}

		.boxed > .text {
			padding: 12px 18px 16px;
		}
	}
</style>
