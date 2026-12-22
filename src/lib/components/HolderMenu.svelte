<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Worker } from '#lib/work.ts';
	import ChoiceMenu from './ChoiceMenu.svelte';

	// Who works on a post, for who gives work: the name is the menu that changes it.
	interface Props {
		post: number;
		holder: string | undefined;
		workers: Worker[];
		/** What a screen reader calls it. */
		label: string;
		action: string;
		send: SubmitFunction;
	}
	let { post, holder = '', workers, label, action, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.work);

	const choices = $derived([
		{ value: '', label: holder ? t.nobody : t.assign },
		...workers.map(({ id, username, holds, me }) => {
			const name = me ? `${username} (${i18n.t.members.you})` : username;
			// How much the others hold helps to choose. The one who has it is only named.
			return { value: id, label: id === holder ? name : t.worker(name, holds) };
		})
	]);
</script>

<ChoiceMenu
	id="holder-{post}"
	name="to"
	value={holder}
	{choices}
	{label}
	save={i18n.t.members.save}
	{action}
	{send}
>
	<input type="hidden" name="post" value={post} />
	<input type="hidden" name="from" value={holder} />
</ChoiceMenu>
