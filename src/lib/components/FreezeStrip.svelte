<script lang="ts">
	import IconFreeze from '@tabler/icons-svelte/icons/snowflake';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { settingsAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { writeFreeze, type Freeze } from '#lib/labels.ts';
	import { can, type Holder } from '#lib/roles.ts';
	import Strip from './Strip.svelte';

	// The bugfix freeze, on one line under the header: for the team. Residents never see it.
	interface Props {
		freeze: Freeze | undefined;
		person: Holder | undefined;
	}
	let { freeze, person }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.freeze);
	/** The settings have a menu for it. */
	const mayEnd = $derived(can(person, 'freeze') && page.route.id !== '/settings');

	/** How it was before "End it", for Undo. */
	let was = $state<string>();
	afterNavigate(() => {
		was = undefined;
	});

	const send: SubmitFunction = () => {
		const before = freeze && writeFreeze(freeze);
		return async ({ result }) => {
			if (result.type === 'success') was = before;
			await refreshAll();
		};
	};
</script>

{#if freeze || (was && mayEnd)}
	<Strip
		title={t.title}
		icon={IconFreeze}
		words={freeze ? t.strip(freeze.labels, freeze.until) : t.over}
	>
		{#if mayEnd}
			<form method="POST" action="{settingsAddress('general')}?/freeze" use:enhance={send}>
				<input type="hidden" name="value" value={freeze ? 'off' : was} />
				<button class="text-link">{freeze ? t.end : i18n.t.settings.undo}</button>
			</form>
		{/if}
	</Strip>
{/if}
