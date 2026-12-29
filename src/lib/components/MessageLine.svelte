<script lang="ts">
	import IconNote from '@tabler/icons-svelte/icons/lock';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MessageRow } from '#lib/requests.ts';
	import Bubble from './Bubble.svelte';
	import Pictures from './Pictures.svelte';
	import WrittenText from './WrittenText.svelte';

	// What someone said in a private request. A note is only ever here for the team.
	let { message, now }: { message: MessageRow; now: Date } = $props();
	const i18n = getI18n();
</script>

<Bubble
	username={message.author}
	photo={message.photo}
	mine={message.mine}
	name={message.author ?? i18n.t.comments.deleted}
	at={message.createdAt}
	{now}
	team={message.fromTeam && !message.note}
	note={message.note}
	chips={message.note ? note : undefined}
	onCard
>
	<WrittenText text={message.written} />
	<Pictures pictures={message.pictures} small />
</Bubble>

{#snippet note()}
	<span class="chip"><IconNote size={16} aria-hidden="true" />{i18n.t.inbox.note}</span>
{/snippet}

<style>
	.chip {
		--chip: var(--amber-soft);
		--chip-text: var(--amber);
	}
</style>
