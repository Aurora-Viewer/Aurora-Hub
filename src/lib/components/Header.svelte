<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import IconBug from '@tabler/icons-svelte/icons/bug';
	import IconBulb from '@tabler/icons-svelte/icons/bulb';
	import IconLogin from '@tabler/icons-svelte/icons/login-2';
	import IconMenu from '@tabler/icons-svelte/icons/menu-2';
	import logo from '#lib/assets/aurora-logo.svg';
	import type { Board } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Locale } from '#lib/i18n/index.ts';
	import LanguageMenu from './LanguageMenu.svelte';

	let { locale }: { locale: Locale } = $props();
	const i18n = getI18n();

	const sections: { board: Board; icon: typeof IconBug }[] = [
		{ board: 'problems', icon: IconBug },
		{ board: 'ideas', icon: IconBulb }
	];

	let open = $state(false);
	let menuButton = $state<HTMLButtonElement>();

	afterNavigate(() => {
		open = false;
	});

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		open = false;
		menuButton?.focus();
	}
</script>

{#snippet links()}
	{#each sections as { board, icon: Icon } (board)}
		<a
			class="tab"
			href={resolve('/[board=board]', { board })}
			aria-current={page.params.board === board ? 'page' : undefined}
		>
			<Icon size={20} aria-hidden="true" />{i18n.t.header[board]}
		</a>
	{/each}
{/snippet}

<header>
	<!-- Escape closes the phone menu from anywhere in the header, as in any menu. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="row" onkeydown={closeOnEscape}>
		<a class="logo" href={resolve('/[board=board]', { board: 'problems' })}>
			<img src={logo} alt="" width="36" height="36" />
			<span>{i18n.t.siteName}</span>
		</a>
		<nav class="wide" aria-label={i18n.t.header.sections}>{@render links()}</nav>
		<div class="right">
			<div class="wide"><LanguageMenu {locale} /></div>
			<a class="button sign-in" href={resolve('/[page=soon]', { page: 'sign-in' })}>
				<IconLogin size={20} aria-hidden="true" />{i18n.t.header.signIn}
			</a>
			<button
				bind:this={menuButton}
				class="menu"
				type="button"
				aria-expanded={open}
				aria-controls="header-sheet"
				aria-label={i18n.t.header.menu}
				onclick={() => (open = !open)}
			>
				<IconMenu size={22} aria-hidden="true" />
			</button>
		</div>
		<div id="header-sheet" class="sheet" hidden={!open}>
			<nav aria-label={i18n.t.header.sections}>{@render links()}</nav>
			<LanguageMenu {locale} />
		</div>
	</div>
</header>

<style>
	header {
		position: relative;
		z-index: 20;
		border-bottom: 1px solid var(--divider);
		background: rgb(7 11 31 / 0.82);
		backdrop-filter: blur(14px);
	}

	.row {
		display: flex;
		align-items: center;
		gap: 24px;
		padding: 12px var(--header-side);
		white-space: nowrap;
	}

	.logo {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		color: var(--text);
		font-size: 19px;
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	.logo:hover {
		text-decoration: none;
	}

	nav {
		display: flex;
		gap: 6px;
	}

	.tab {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding-inline: 16px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	.tab:hover {
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	.tab[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.right {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.sign-in {
		min-height: 48px;
		padding-inline: 20px;
		font-size: 16px;
	}

	.menu {
		display: none;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	.menu:hover,
	.menu[aria-expanded='true'] {
		background: var(--surface-2);
	}

	.sheet {
		display: none;
	}

	@media (max-width: 999.98px) {
		.wide {
			display: none;
		}

		.menu {
			display: inline-flex;
		}

		.right {
			gap: 8px;
		}

		.sheet:not([hidden]) {
			position: absolute;
			top: calc(100% + 1px);
			left: 0;
			right: 0;
			display: flex;
			flex-direction: column;
			gap: 8px;
			padding: 16px var(--header-side) 24px;
			border-bottom: 1px solid var(--divider);
			background: var(--surface);
		}

		.sheet nav {
			flex-direction: column;
		}

		.sheet .tab {
			padding-inline: 12px;
		}
	}

	@media (max-width: 479.98px) {
		.row {
			gap: 12px;
		}

		.sign-in {
			padding-inline: 14px;
		}

		.sign-in > :global(svg) {
			display: none;
		}
	}
</style>
