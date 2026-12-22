<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Role } from '#lib/roles.ts';
	import SignOut from './SignOut.svelte';

	let { username, role }: { username: string; role: Role } = $props();
	const i18n = getI18n();

	let open = $state(false);
	let whole = $state<HTMLDivElement>();
	let button = $state<HTMLButtonElement>();

	afterNavigate(() => {
		open = false;
	});

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		event.stopPropagation();
		open = false;
		button?.focus();
	}

	function closeOutside(event: Event) {
		if (event.target instanceof Node && !whole?.contains(event.target)) open = false;
	}
</script>

<svelte:window onpointerdown={closeOutside} onfocusin={closeOutside} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={whole} class="whole" onkeydown={closeOnEscape}>
	<button
		bind:this={button}
		type="button"
		aria-expanded={open}
		aria-controls="account-menu"
		onclick={() => (open = !open)}
	>
		<span class="read-out">{i18n.t.header.account}</span>
		<span class="photo" aria-hidden="true">{username.charAt(0).toUpperCase()}</span>
		<span class="who">
			<span class="name">{username}</span>
			<span class="role">{i18n.t.roles[role]}</span>
		</span>
	</button>
	<div id="account-menu" class="menu" hidden={!open}><SignOut /></div>
</div>

<style>
	.whole {
		position: relative;
		min-width: 0;
	}

	button {
		max-width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 4px 14px 4px 4px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		text-align: left;
		cursor: pointer;
	}

	button:hover,
	button[aria-expanded='true'] {
		background: var(--surface-2);
	}

	.photo {
		flex: none;
		width: 38px;
		height: 38px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--primary);
		color: var(--on-primary);
		font-size: 16px;
		font-weight: 700;
	}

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

	.menu {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		width: 256px;
		padding: 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
	}
</style>
