<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Role } from '#lib/roles.ts';
	import Photo from './Photo.svelte';
	import Popup from './Popup.svelte';
	import SignOut from './SignOut.svelte';

	let { username, role }: { username: string; role: Role } = $props();
	const i18n = getI18n();
</script>

<Popup id="account-menu" width={256}>
	{#snippet face()}
		<span class="read-out">{i18n.t.header.account}</span>
		<Photo {username} mine />
		<span class="who">
			<span class="name">{username}</span>
			<span class="role">{i18n.t.roles[role]}</span>
		</span>
	{/snippet}
	<SignOut />
</Popup>

<style>
	.who {
		min-width: 0;
		max-width: 160px;
		display: flex;
		flex-direction: column;
	}

	.name,
	.role {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.name {
		font-size: 15px;
		line-height: 20px;
		font-weight: 600;
	}

	.role {
		color: var(--text-3);
		font-size: 14px;
		line-height: 18px;
	}
</style>
