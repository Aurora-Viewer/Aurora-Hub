<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { EpicName } from '#lib/tasks.ts';
	import ChoiceMenu from './ChoiceMenu.svelte';

	// The epic a task or a post is in, for who may change it.
	interface Props {
		epic: EpicName | undefined;
		/** Those that are open. */
		epics: EpicName[];
		labelledby: string;
		send: SubmitFunction;
		plain?: boolean;
	}
	let { epic, epics, labelledby, send, plain = false }: Props = $props();
	const i18n = getI18n();
	const value = $derived(epic ? String(epic.id) : '');
	const choices = $derived([
		{ value: '', label: i18n.t.tasks.noEpic },
		// The one it is in may be closed by now.
		...(epic && !epics.some(({ id }) => id === epic.id) ? [epic, ...epics] : epics).map(
			({ id, title }) => ({ value: String(id), label: title })
		)
	]);
</script>

<ChoiceMenu
	id="epic"
	name="to"
	{value}
	{choices}
	{labelledby}
	save={i18n.t.tasks.save}
	action="?/epic"
	{send}
	{plain}
>
	<input type="hidden" name="from" {value} />
</ChoiceMenu>
