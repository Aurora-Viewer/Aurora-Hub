<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconBug from '@tabler/icons-svelte/icons/bug';
	import IconBulb from '@tabler/icons-svelte/icons/bulb';
	import IconLogin from '@tabler/icons-svelte/icons/login-2';
	import IconMenu from '@tabler/icons-svelte/icons/menu-2';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconTests from '@tabler/icons-svelte/icons/test-pipe';
	import { postingAddress, pullsAddress, signInAddress, testsAddress } from '#lib/address.ts';
	import logo from '#lib/assets/aurora-logo.svg';
	import type { BellLine } from '#lib/bell.ts';
	import type { Reminder } from '#lib/calendar.ts';
	import { kindOf, type Board } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Locale } from '#lib/i18n/index.ts';
	import type { Holder, Role } from '#lib/roles.ts';
	import AccountLinks from './AccountLinks.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import Bell from './Bell.svelte';
	import LanguageMenu from './LanguageMenu.svelte';
	import NextEvent from './NextEvent.svelte';
	import { isTeamPage, teamPagesFor, type Waiting } from './team-pages.ts';
	import TeamLinks from './TeamLinks.svelte';
	import TeamMenu from './TeamMenu.svelte';

	interface Props {
		locale: Locale;
		person: (Holder & { username: string; role: Role; photo: string | null }) | undefined;
		bell: { rows: BellLine[]; at: Date } | undefined;
		/** What waits on the team's pages. */
		waiting: Waiting;
		/** They linked their GitHub account. */
		gitHub: boolean;
		/** The next event of the calendar, for who opens it. */
		next: Reminder | undefined;
		/** Its hour is theirs, and not the team's. */
		hoursKnown: boolean;
		/** Tests ask for them, and no menu of the team leads there. */
		bench: boolean;
		/** They cannot post for now. */
		readOnly: boolean;
	}
	let { locale, person, bell, waiting, gitHub, next, hoursKnown, bench, readOnly }: Props =
		$props();
	const i18n = getI18n();

	const sections: { board: Board; icon: typeof IconBug }[] = [
		{ board: 'problems', icon: IconBug },
		{ board: 'ideas', icon: IconBulb }
	];

	const kind = $derived(kindOf(page.params.board === 'ideas' ? 'ideas' : 'problems'));

	const teamPages = $derived(teamPagesFor(person));
	const someWaits = $derived(Object.values(waiting).some((count) => count > 0));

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
	{#if gitHub}
		<a
			class="tab"
			href={pullsAddress()}
			aria-current={page.route.id === '/pull-requests' ? 'page' : undefined}
		>
			<IconGitHub size={20} aria-hidden="true" />{i18n.t.pulls.tab}
		</a>
	{/if}
	{#if bench}
		<a
			class="tab"
			href={testsAddress()}
			aria-current={page.route.id?.startsWith('/tests') ? 'page' : undefined}
		>
			<IconTests size={20} aria-hidden="true" />{i18n.t.tests.tab}
		</a>
	{/if}
{/snippet}

<header>
	<!-- Escape closes the phone menu from anywhere in the header, as in any menu. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="row" onkeydown={closeOnEscape}>
		<a class="logo" href={resolve('/[board=board]', { board: 'problems' })}>
			<img src={logo} alt="" width="36" height="36" />
			<span class:short={person}>{i18n.t.siteName}</span>
		</a>
		<nav class="wide" aria-label={i18n.t.header.sections}>
			{@render links()}
			{#if teamPages.length > 0}
				<TeamMenu pages={teamPages} {waiting} here={isTeamPage(page.route.id)} />
			{/if}
		</nav>
		{#if next}<div class="next"><NextEvent {next} known={hoursKnown} /></div>{/if}
		<div class="right">
			<div class="wide"><LanguageMenu {locale} /></div>
			{#if person && !readOnly && page.route.id !== '/post'}
				<a class="button post" href={postingAddress({ kind })}>
					<IconPlus size={20} aria-hidden="true" />{i18n.t.header.post}
				</a>
			{/if}
			{#if person}
				{#if bell}<Bell {...bell} />{/if}
				<div class="account"><AccountMenu {...person} /></div>
			{:else if page.route.id !== '/sign-in'}
				<a class="button sign-in" href={signInAddress(page.url.pathname + page.url.search)}>
					<IconLogin size={20} aria-hidden="true" />{i18n.t.header.signIn}
				</a>
			{/if}
			<button
				bind:this={menuButton}
				class="menu"
				type="button"
				aria-expanded={open}
				aria-controls="header-sheet"
				aria-label={someWaits
					? `${i18n.t.header.menu}, ${i18n.t.header.waiting}`
					: i18n.t.header.menu}
				onclick={() => (open = !open)}
			>
				<IconMenu size={22} aria-hidden="true" />
				{#if someWaits}<span class="dot" aria-hidden="true"></span>{/if}
			</button>
		</div>
		<div id="header-sheet" class="sheet" hidden={!open}>
			{#if next}<NextEvent {next} known={hoursKnown} />{/if}
			<nav aria-label={i18n.t.header.sections}>{@render links()}</nav>
			{#if teamPages.length > 0}
				<nav class="sheet-team" aria-labelledby="sheet-team">
					<p id="sheet-team">{i18n.t.header.team}</p>
					<TeamLinks pages={teamPages} {waiting} />
				</nav>
			{/if}
			{#if person}
				<section class="sheet-account" aria-label={i18n.t.header.account}>
					<p><strong>{person.username}</strong> · {i18n.t.roles[person.role]}</p>
					<AccountLinks />
				</section>
			{/if}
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
		flex: 1 1 0;
		min-width: 0;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 12px;
	}

	.account {
		min-width: 0;
	}

	/* It gives way to the rest of the bar. */
	.next {
		flex: 0 1 auto;
		min-width: 0;
		margin-left: auto;
	}

	.next + .right {
		flex: none;
		max-width: 50%;
	}

	.sheet-account {
		display: none;
	}

	.sign-in,
	.post {
		min-height: 48px;
		padding-inline: 20px;
		font-size: 16px;
	}

	.menu {
		position: relative;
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

	.dot {
		position: absolute;
		top: 8px;
		right: 8px;
		width: 11px;
		height: 11px;
		border: 2px solid var(--bg);
		border-radius: 50%;
		background: var(--warn);
	}

	.sheet {
		display: none;
	}

	/* No room for the next event in the bar: src/routes/+layout.svelte has a line for it. */
	@media (max-width: 1599.98px) {
		.next {
			display: none;
		}

		.next + .right {
			flex: 1 1 0;
			max-width: none;
		}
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

		.sheet-team p {
			padding: 8px 12px 0;
			color: var(--text-3);
			font-size: 15px;
			line-height: 22px;
		}
	}

	/* No room for the account beside the logo: it goes in the menu. */
	@media (max-width: 699.98px) {
		.account {
			display: none;
		}

		.sheet-account {
			display: block;
		}

		.sheet-account p {
			padding: 8px 12px;
			color: var(--text-3);
			font-size: 15px;
			line-height: 22px;
			overflow: hidden;
			text-overflow: ellipsis;
		}

		.sheet-account strong {
			color: var(--text);
			font-weight: 600;
		}
	}

	@media (max-width: 479.98px) {
		.row {
			gap: 12px;
		}

		/* Nor for the name beside the logo, with Post and the bell. */
		.short {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.sign-in {
			padding-inline: 14px;
		}

		.sign-in > :global(svg) {
			display: none;
		}
	}
</style>
