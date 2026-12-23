<script lang="ts">
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import ChoiceMenu from '#lib/components/ChoiceMenu.svelte';
	import LabelButton from '#lib/components/LabelButton.svelte';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import SwitchSetting from '#lib/components/SwitchSetting.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Label } from '#lib/labels.ts';

	// The bugfix freeze: until when, and what goes on meanwhile.
	interface Props {
		/** As src/lib/labels.ts writes it. */
		value: string;
		/** The days it can last until. */
		days: Date[];
		/** It starts by itself before each release. */
		everyWeek: boolean;
		kinds: Label[];
		/** What the last press changed. */
		saved: { before: string; after: string } | undefined;
		undone: boolean;
		send: SubmitFunction;
	}
	let { value, days, everyWeek, kinds, saved, undone, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings);

	const choices = $derived([
		{ value: 'off', label: t.freeze.off },
		...days.map((day) => ({ value: day.toISOString(), label: t.freeze.until(day) })),
		{ value: 'on', label: t.freeze.on }
	]);
	const last = $derived(kinds.filter(({ inFreeze }) => inFreeze).length === 1);
</script>

<SettingRow id="freeze" title={t.freeze.title} hint={t.freeze.hint}>
	{#snippet control()}
		<div class="menu">
			<ChoiceMenu
				id="freeze"
				name="value"
				{value}
				{choices}
				labelledby="freeze-title"
				describedby="freeze-hint"
				save={t.save}
				action="?/freeze"
				{send}
			/>
		</div>
	{/snippet}
	<div class="result" role="status">
		{#if saved}
			<p><IconDone size={20} aria-hidden="true" />{undone ? t.undone : t.saved}</p>
			{#if !undone && saved.before !== saved.after}
				<form method="POST" action="?/freeze" use:enhance={send}>
					<input type="hidden" name="value" value={saved.before} />
					<input type="hidden" name="undo" value="yes" />
					<button class="text-link">{t.undo}</button>
				</form>
			{/if}
		{/if}
	</div>
</SettingRow>
<SwitchSetting
	id="freeze-every-week"
	title={t.freeze.everyWeek}
	hint={t.freeze.everyWeekHint}
	on={everyWeek}
	action="?/everyWeek"
	{send}
/>
<SettingRow id="freeze-labels" title={t.freeze.labels} hint={t.freeze.labelsHint}>
	{#snippet control()}
		<form
			method="POST"
			action="?/allow"
			class="labels"
			aria-labelledby="freeze-labels-title"
			use:enhance={send}
		>
			{#each kinds as label (label.id)}
				<LabelButton {label} on={label.inFreeze} locked={last && label.inFreeze} />
			{/each}
		</form>
	{/snippet}
</SettingRow>

<style>
	.menu {
		width: 220px;
	}

	@media (max-width: 700px) {
		.menu {
			width: 260px;
			max-width: 100%;
		}
	}

	.labels {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
