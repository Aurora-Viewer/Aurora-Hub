<script lang="ts">
	import IconLeave from '@tabler/icons-svelte/icons/user-minus';
	import IconTake from '@tabler/icons-svelte/icons/user-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { getI18n } from '#lib/i18n/context.ts';
	import { fieldOf, type Thing } from '#lib/work.ts';

	// "I'll take it" on a post or a task that nobody holds, and "Let go" for who holds it.
	interface Props {
		about: Thing;
		mine: boolean;
		/** Nothing else on the page matters more. */
		main?: boolean;
		/** What it is about, where the page has several. */
		describedby?: string;
		action: string;
		send: SubmitFunction;
	}
	let { about, mine, main = false, describedby, action, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.work);
	const field = $derived(fieldOf(about));
</script>

<form method="POST" {action} use:enhance={send}>
	<input type="hidden" name={field.name} value={field.id} />
	<input type="hidden" name="from" value={mine ? 'me' : ''} />
	<input type="hidden" name="to" value={mine ? '' : 'me'} />
	{#if mine}
		<button class="text-link" aria-describedby={describedby}>
			<IconLeave size={20} aria-hidden="true" />{t.letGo}
		</button>
	{:else}
		<button class="button" class:quiet={!main} aria-describedby={describedby}>
			<IconTake size={20} aria-hidden="true" />{t.take}
		</button>
	{/if}
</form>

<style>
	.button {
		width: 100%;
		min-height: 48px;
		padding-inline: 16px;
		font-size: 16px;
	}
</style>
