<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { getI18n } from '#lib/i18n/context.ts';
	import { fieldOf, type Thing, type Worker } from '#lib/work.ts';
	import ChoiceMenu from './ChoiceMenu.svelte';

	// Who works on a post or a task, for who gives work: the name is the menu that changes it.
	interface Props {
		about: Thing;
		holder: string | undefined;
		workers: Worker[];
		/** What a screen reader calls it. */
		label: string;
		action: string;
		send: SubmitFunction;
		plain?: boolean;
	}
	let { about, holder = '', workers, label, action, send, plain = false }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.work);
	const field = $derived(fieldOf(about));

	const choices = $derived([
		// Beside the name of the fact, the menu says who, not what to do.
		{ value: '', label: holder || plain ? t.nobody : t.assign },
		...workers.map(({ id, username, holds, me }) => {
			const name = me ? `${username} (${i18n.t.members.you})` : username;
			// How much the others hold helps to choose. The one who has it is only named.
			return { value: id, label: id === holder ? name : t.worker(name, holds) };
		})
	]);
</script>

<ChoiceMenu
	id="holder-{field.name}-{field.id}"
	name="to"
	value={holder}
	{choices}
	{label}
	save={i18n.t.members.save}
	{action}
	{send}
	{plain}
>
	<input type="hidden" name={field.name} value={field.id} />
	<input type="hidden" name="from" value={holder} />
</ChoiceMenu>
