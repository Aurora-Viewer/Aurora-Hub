<script lang="ts">
	import IconPosts from '@tabler/icons-svelte/icons/message-2';
	import IconSettings from '@tabler/icons-svelte/icons/settings';
	import IconStar from '@tabler/icons-svelte/icons/star';
	import { page } from '$app/state';
	import { profileAddress, type ProfilePage } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import SignOut from './SignOut.svelte';

	// What someone finds under their name: in the header's menu, and in the phone's.
	const i18n = getI18n();
	const PAGES: { name: ProfilePage; route: string; icon: typeof IconStar }[] = [
		{ name: 'posts', route: '/profile', icon: IconPosts },
		{ name: 'following', route: '/profile/following', icon: IconStar },
		{ name: 'settings', route: '/profile/settings', icon: IconSettings }
	];
</script>

<ul>
	{#each PAGES as { name, route, icon: Icon } (name)}
		<li>
			<a
				class="menu-row"
				href={profileAddress(name)}
				aria-current={page.route.id === route ? 'page' : undefined}
			>
				<Icon size={20} aria-hidden="true" />{i18n.t.profile[name]}
			</a>
		</li>
	{/each}
	<li class="out"><SignOut /></li>
</ul>

<style>
	.out {
		margin-top: 8px;
		padding-top: 8px;
		border-top: 1px solid var(--divider);
	}
</style>
