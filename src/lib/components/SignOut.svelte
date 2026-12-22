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
	<button class="menu-row">
		<IconLogout size={20} aria-hidden="true" />{i18n.t.header.signOut}
	</button>
</form>
