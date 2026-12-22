<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MemberAnswer } from '#lib/members.ts';

	// What the last change did, and the way back.
	interface Props {
		answer: MemberAnswer | undefined;
		action: string;
		send: SubmitFunction;
	}
	let { answer, action, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.members);
	const done = $derived(answer && 'changed' in answer ? answer : undefined);
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);
	const canUndo = $derived(
		done &&
			!done.undone &&
			done.changed.after !== 'founder' &&
			done.changed.before !== done.changed.after
	);
</script>

<div class="result" role="status">
	{#if done}
		<p>
			<IconDone size={20} aria-hidden="true" />
			{t.given(done.changed.username, i18n.t.roles[done.changed.after])}
		</p>
		{#if canUndo}
			<form method="POST" {action} use:enhance={send}>
				<input type="hidden" name="id" value={done.changed.id} />
				<input type="hidden" name="to" value={done.changed.before} />
				<input type="hidden" name="undo" value="yes" />
				<button class="text-link">{t.undo}</button>
			</form>
		{/if}
	{/if}
</div>
{#if why}
	<p class="result wrong" role="alert">
		<IconAlert size={20} aria-hidden="true" />{why === 'failed' ? i18n.t.teamHalf.failed : t[why]}
	</p>
{/if}
