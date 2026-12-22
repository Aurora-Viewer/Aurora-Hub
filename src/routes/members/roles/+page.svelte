<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import type { SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { membersAddress, rolesAddress } from '#lib/address.ts';
	import SwitchSetting from '#lib/components/SwitchSetting.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { NEEDS, SWITCHED_ROLES, SWITCHES, type Switched } from '#lib/roles.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.members);
	const people = $derived(data.people[data.role] ?? 0);
	const groups = Object.entries(SWITCHES) as [keyof typeof SWITCHES, readonly Switched[]][];

	const has = (right: Switched) => data.rights.includes(right);
	/** The right to switch on before this one. */
	const missing = (right: Switched) => {
		const needed = NEEDS[right] as Switched | undefined;
		return needed && !has(needed) ? needed : undefined;
	};

	let failed = $state(false);
	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			failed = result.type !== 'success';
			await refreshAll();
		};
</script>

<svelte:head>
	<title>{t.roles} · {i18n.t.siteName}</title>
</svelte:head>

<p class="intro">{t.intro}</p>
<nav aria-label={t.roles}>
	{#each SWITCHED_ROLES as role (role)}
		<a
			class="chip"
			href={rolesAddress(role)}
			aria-current={role === data.role ? 'page' : undefined}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{i18n.t.roles[role]}
		</a>
	{/each}
</nav>

<p class="people">
	{#if people > 0}
		{t.found(people)}
		<a class="text-link" href={membersAddress({ role: data.role })}>{t.see}</a>
	{:else}
		{t.nobody}
	{/if}
</p>
{#if failed}
	<p class="result wrong" role="alert">
		<IconAlert size={20} aria-hidden="true" />{i18n.t.teamHalf.failed}
	</p>
{/if}

<div class="columns">
	{#each groups as [group, rights] (group)}
		<section aria-labelledby="{group}-title">
			<h2 id="{group}-title">{t.groups[group]}</h2>
			{#each rights as right (right)}
				{@const needed = missing(right)}
				<SwitchSetting
					id={right}
					title={t.rights[right].title}
					hint={needed ? t.needs(t.rights[needed].title) : t.rights[right].hint}
					on={has(right)}
					locked={needed !== undefined}
					action="?/right&role={data.role}&right={right}"
					{send}
				/>
			{/each}
		</section>
	{/each}
</div>

<style>
	.intro {
		color: var(--text-2);
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 20px;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	.chip:hover {
		border-color: var(--border-hover);
		color: var(--text);
		text-decoration: none;
	}

	.chip[aria-current] {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.people {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 12px;
		min-height: 44px;
		margin-top: 8px;
		color: var(--text-2);
	}

	.columns {
		display: grid;
		gap: 40px 64px;
		margin-top: 24px;
	}

	@media (min-width: 1000px) {
		.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
