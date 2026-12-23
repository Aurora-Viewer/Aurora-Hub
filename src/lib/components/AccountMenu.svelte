<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Role } from '#lib/roles.ts';
	import Photo from './Photo.svelte';
	import Popup from './Popup.svelte';
	import AccountLinks from './AccountLinks.svelte';

	interface Props {
		username: string;
		role: Role;
		photo: string | null;
	}
	let { username, role, photo }: Props = $props();
	const i18n = getI18n();
</script>

<Popup id="account-menu" width={256}>
	{#snippet face()}
		<span class="read-out">{i18n.t.header.account}</span>
		<Photo {username} {photo} mine />
		<span class="who">
			<span class="name">{username}</span>
			<span class="role">{i18n.t.roles[role]}</span>
		</span>
	{/snippet}
	<AccountLinks />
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

	/* The team has one menu more: a letter of the name would be left. */
	@media (max-width: 1199.98px) {
		.who {
			display: none;
		}
	}
</style>
