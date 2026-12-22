<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import IconLogout from '@tabler/icons-svelte/icons/logout';
	import { getI18n } from '#lib/i18n/context.ts';

	const i18n = getI18n();
	const to = $derived(encodeURIComponent(page.url.pathname + page.url.search));
</script>

<form method="POST" action="{resolve('/sign-out')}?to={to}" use:enhance>
	<button><IconLogout size={20} aria-hidden="true" />{i18n.t.header.signOut}</button>
</form>

<style>
	button {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding-inline: 12px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	button:hover {
		background: var(--surface-2);
		color: var(--text);
	}
</style>
