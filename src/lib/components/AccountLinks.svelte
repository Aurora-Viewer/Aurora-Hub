<script lang="ts">
	import IconRequests from '@tabler/icons-svelte/icons/mail';
	import IconPosts from '@tabler/icons-svelte/icons/message-2';
	import IconSettings from '@tabler/icons-svelte/icons/settings';
	import IconStar from '@tabler/icons-svelte/icons/star';
	import { page } from '$app/state';
	import { profileAddress, requestsAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import SignOut from './SignOut.svelte';

	// What someone finds under their name: in the header's menu, and in the phone's.
	const i18n = getI18n();
	const pages = $derived([
		{
			name: i18n.t.profile.posts,
			address: profileAddress('posts'),
			icon: IconPosts,
			here: page.route.id === '/profile'
		},
		{
			name: i18n.t.profile.following,
			address: profileAddress('following'),
			icon: IconStar,
			here: page.route.id === '/profile/following'
		},
		{
			name: i18n.t.requests.title,
			address: requestsAddress(),
			icon: IconRequests,
			here: page.route.id?.startsWith('/requests') ?? false
		},
		{
			name: i18n.t.profile.settings,
			address: profileAddress('settings'),
			icon: IconSettings,
			here: page.route.id === '/profile/settings'
		}
	]);
</script>

<ul>
	{#each pages as { name, address, icon: Icon, here } (address)}
		<li>
			<a class="menu-row" href={address} aria-current={here ? 'page' : undefined}>
				<Icon size={20} aria-hidden="true" />{name}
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
