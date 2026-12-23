<script lang="ts">
	import { version } from '$app/env';
	import '@fontsource-variable/inter/wght.css';
	import '../app.css';
	import logo from '#lib/assets/aurora-logo.svg';
	import { refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import Footer from '#lib/components/Footer.svelte';
	import FreezeStrip from '#lib/components/FreezeStrip.svelte';
	import Header from '#lib/components/Header.svelte';
	import BackupStrip from '#lib/components/BackupStrip.svelte';
	import BlockedStrip from '#lib/components/BlockedStrip.svelte';
	import MaintenanceStrip from '#lib/components/MaintenanceStrip.svelte';
	import NewsPopup from '#lib/components/NewsPopup.svelte';
	import NextEvent from '#lib/components/NextEvent.svelte';
	import { isTeamPage } from '#lib/components/team-pages.ts';
	import { ZONE_COOKIE } from '#lib/days.ts';
	import { setI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	setI18n({
		get t() {
			return data.messages;
		}
	});

	// The server writes the page's language; this follows a change made in the menu.
	$effect(() => {
		document.documentElement.lang = data.locale;
	});

	// The calendar says its hours in the time zone of the browser: only the browser knows it.
	let told = false;
	$effect(() => {
		if (!data.hours || told) return;
		told = true;
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (document.cookie.split('; ').includes(`${ZONE_COOKIE}=${zone}`)) return;
		const secure = location.protocol === 'https:' ? '; secure' : '';
		document.cookie = `${ZONE_COOKIE}=${zone}; path=/; max-age=31536000; samesite=lax${secure}`;
		void refreshAll();
	});
</script>

<svelte:head>
	<link rel="icon" type="image/svg+xml" href={logo} />
</svelte:head>

<div class="page">
	{#if !isTeamPage(page.route.id)}<div class="light" aria-hidden="true"></div>{/if}
	<a class="skip" href="#content">{data.messages.header.skip}</a>
	{#if data.testSite}
		<aside class="test-site">{data.messages.testSite(version)}</aside>
	{/if}
	<Header
		locale={data.locale}
		person={data.person}
		bell={data.bell}
		waiting={data.waiting}
		gitHub={data.gitHub}
		next={data.next}
		hoursKnown={data.hours?.known ?? false}
		readOnly={data.readOnly}
		bench={data.bench}
	/>
	{#if data.backups}<BackupStrip backups={data.backups} now={data.at} />{/if}
	{#if data.maintenance}<MaintenanceStrip readOnly={data.noRequests} />{/if}
	{#if data.blocked}
		<BlockedStrip blocked={data.blocked} noRequests={data.noRequests} now={data.at} />
	{/if}
	<FreezeStrip freeze={data.freeze} person={data.person} />
	{#if data.next}
		<nav class="next" aria-label={data.messages.teamPages.calendar}>
			<NextEvent next={data.next} known={data.hours?.known ?? false} />
		</nav>
	{/if}
	<main id="content" class="box" tabindex="-1">
		{@render children()}
	</main>
	<Footer />
	{#if data.bell}<NewsPopup {...data.bell} />{/if}
</div>

<style>
	.page {
		position: relative;
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	/* The one soft aurora light, behind the heading. */
	.light {
		position: absolute;
		inset: 0 0 auto;
		height: 360px;
		pointer-events: none;
		background:
			radial-gradient(55% 100% at 30% 0%, rgb(139 92 246 / 0.2), transparent 70%),
			radial-gradient(45% 90% at 75% 0%, rgb(94 234 212 / 0.1), transparent 70%);
	}

	/* Where the bar on top has no room for it. A phone has it in the menu. */
	.next {
		position: relative;
		display: flex;
		justify-content: flex-end;
		padding: 4px calc(var(--header-side) - 12px) 0;
	}

	.next > :global(a) {
		min-height: 32px;
	}

	@media (max-width: 999.98px), (min-width: 1600px) {
		.next {
			display: none;
		}
	}

	.test-site {
		position: relative;
		padding: 6px 16px;
		background: var(--surface-2);
		color: var(--text-2);
		font-size: 14px;
		line-height: 20px;
		text-align: center;
	}

	main {
		position: relative;
		flex: 1 0 auto;
		padding-block: 48px 80px;
	}

	main:focus {
		outline: none;
	}

	.skip {
		position: absolute;
		z-index: 30;
		top: 12px;
		left: 12px;
		padding: 11px 16px;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
		font-weight: 600;
		transform: translateY(-200%);
	}

	.skip:focus {
		transform: none;
	}
</style>
