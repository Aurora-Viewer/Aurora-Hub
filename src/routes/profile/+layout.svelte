<script lang="ts">
	import { page } from '$app/state';
	import { profileAddress } from '#lib/address.ts';
	import Photo from '#lib/components/Photo.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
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

<Tabs
	label={t.label}
	tabs={tabs.map(({ name, route, count }) => ({
		name: t[name],
		address: profileAddress(name),
		count,
		here: page.route.id === route
	}))}
/>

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

	@media (max-width: 700px) {
		.heading {
			gap: 16px;
		}
	}
</style>
