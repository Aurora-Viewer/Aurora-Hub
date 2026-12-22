<script lang="ts">
	import IconNote from '@tabler/icons-svelte/icons/lock';
	import logo from '#lib/assets/aurora-logo.svg';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MessageRow } from '#lib/requests.ts';
	import Photo from './Photo.svelte';
	import Pictures from './Pictures.svelte';
	import WrittenText from './WrittenText.svelte';

	// What someone said in a private request. A note is only ever here for the team.
	let { message, now }: { message: MessageRow; now: Date } = $props();
	const i18n = getI18n();
</script>

<div class="whole" class:note={message.note}>
	<Photo username={message.author} photo={message.photo} mine={message.mine} />
	<div class="text">
		<p class="head">
			<strong>{message.author ?? i18n.t.comments.deleted}</strong>
			{#if message.note}
				<span class="chip"><IconNote size={16} aria-hidden="true" />{i18n.t.inbox.note}</span>
			{:else if message.fromTeam}
				<span class="chip">
					<img src={logo} alt="" width="16" height="16" />{i18n.t.comments.team}
				</span>
			{/if}
			<time datetime={message.createdAt.toISOString()}>{i18n.t.ago(message.createdAt, now)}</time>
		</p>
		<WrittenText text={message.written} />
		<Pictures pictures={message.pictures} small />
	</div>
</div>

<style>
	.whole {
		display: flex;
		gap: 16px;
		padding-block: 20px;
	}

	/* Another colour from end to end: nobody takes it for an answer. */
	.note {
		margin-inline: -16px;
		padding-inline: 16px;
		border-radius: var(--radius);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--amber) 30%, transparent);
		background: color-mix(in srgb, var(--amber) 5%, transparent);
	}

	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		font-size: 15px;
		line-height: 22px;
	}

	strong {
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	time {
		color: var(--text-3);
		font-size: 14px;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 1px 8px;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 14px;
		line-height: 20px;
		font-weight: 600;
	}

	.note .chip {
		background: var(--amber-soft);
		color: var(--amber);
	}
</style>
