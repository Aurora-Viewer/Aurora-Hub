<script lang="ts">
	import { page } from '$app/state';
	import { profileAddress } from '#lib/address.ts';
	import Photo from '#lib/components/Photo.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile);
	const tabs = $derived([
		{ name: 'posts', route: '/profile', count: data.mine.posts },
		{ name: 'following', route: '/profile/following', count: data.mine.followed },
		{ name: 'settings', route: '/profile/settings', count: undefined }
	] as const);
</script>

{#if data.person}
	<div class="heading">
		<Photo username={data.person.username} photo={data.person.photo} mine large />
		<div>
			<h1>{t.hello(data.person.username)}</h1>
			<p>{i18n.t.roles[data.person.role]} · {t.since(data.mine.since)}</p>
		</div>
	</div>
{/if}

<nav aria-label={t.label}>
	{#each tabs as { name, route, count } (name)}
		<a
			href={profileAddress(name)}
			aria-current={page.route.id === route ? 'page' : undefined}
			data-sveltekit-reset="false"
		>
			{t[name]}
			{#if count !== undefined}<span>{i18n.t.count(count)}</span>{/if}
		</a>
	{/each}
</nav>

{@render children()}

<style>
	.heading {
		display: flex;
		align-items: center;
		gap: 20px;
	}

	.heading div {
		min-width: 0;
	}

	h1 {
		overflow-wrap: anywhere;
	}

	.heading p {
		margin-top: 4px;
		color: var(--text-2);
	}

	nav {
		display: flex;
		gap: 8px;
		margin-block: 32px 24px;
		border-bottom: 1px solid var(--divider);
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 52px;
		margin-bottom: -1px;
		padding: 3px 16px 0;
		border-bottom: 3px solid transparent;
		color: var(--text-2);
		font-weight: 600;
		white-space: nowrap;
	}

	a:hover {
		color: var(--text);
		text-decoration: none;
	}

	a[aria-current] {
		border-bottom-color: var(--violet);
		color: var(--text);
	}

	a span {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 700px) {
		.heading {
			gap: 16px;
		}

		nav {
			gap: 0;
			margin-top: 24px;
		}

		a {
			padding-inline: 12px;
		}

		a:first-child {
			padding-left: 0;
		}
	}
</style>
