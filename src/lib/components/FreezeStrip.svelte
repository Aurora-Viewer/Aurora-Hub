<script lang="ts">
	import IconFreeze from '@tabler/icons-svelte/icons/snowflake';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { settingsAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { writeFreeze, type Freeze } from '#lib/labels.ts';
	import { can, type Holder } from '#lib/roles.ts';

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
	<aside class="box" aria-label={t.title}>
		<IconFreeze size={18} aria-hidden="true" />
		<p role="status">{freeze ? t.strip(freeze.labels, freeze.until) : t.over}</p>
		{#if mayEnd}
			<form method="POST" action="{settingsAddress('general')}?/freeze" use:enhance={send}>
				<input type="hidden" name="value" value={freeze ? 'off' : was} />
				<button class="text-link">{freeze ? t.end : i18n.t.settings.undo}</button>
			</form>
		{/if}
	</aside>
{/if}

<style>
	aside {
		position: relative;
		width: 100%;
		max-width: none;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px 10px;
		padding: 8px var(--header-side);
		border-bottom: 1px solid var(--divider);
		background: var(--amber-soft);
		color: var(--amber);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	aside > :global(svg) {
		flex: none;
	}

	form {
		flex: none;
	}

	.text-link {
		min-height: 28px;
		padding-block: 2px;
		font-size: 15px;
		line-height: 22px;
	}
</style>
