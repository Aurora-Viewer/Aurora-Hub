<script lang="ts">
	import IconUser from '@tabler/icons-svelte/icons/user';
	import { resolve } from '$app/paths';

	// Whose name is beside it: a screen reader has nothing to say here.
	interface Props {
		/** Nothing once the account is deleted. */
		username: string | null;
		/** The one they sent. Without it, the first letter of their name. */
		photo: string | null;
		mine?: boolean;
		/** Beside a comment. */
		medium?: boolean;
		/** At the top of their profile. */
		large?: boolean;
		/** On a card of the board. */
		small?: boolean;
	}
	let {
		username,
		photo,
		mine = false,
		medium = false,
		large = false,
		small = false
	}: Props = $props();
</script>

<span class:mine class:medium class:large class:small aria-hidden="true">
	{#if photo}
		<img src={resolve('/photos/[id=uuid]', { id: photo })} alt="" />
	{:else if username}
		{username.charAt(0).toUpperCase()}
	{:else}
		<IconUser size={20} />
	{/if}
</span>

<style>
	span {
		flex: none;
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--violet-text);
		font-size: 16px;
		font-weight: 700;
	}

	.mine {
		background: var(--primary);
		color: var(--on-primary);
	}

	.medium {
		width: 48px;
		height: 48px;
		font-size: 18px;
	}

	.large {
		width: 88px;
		height: 88px;
		border-radius: var(--radius-card);
		font-size: 36px;
	}

	.small {
		width: 28px;
		height: 28px;
		font-size: 14px;
	}

	img {
		width: 100%;
		height: 100%;
		display: block;
		object-fit: cover;
	}

	@media (max-width: 700px) {
		.large {
			width: 64px;
			height: 64px;
			font-size: 28px;
		}
	}
</style>
