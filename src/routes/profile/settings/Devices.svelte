<script lang="ts">
	import IconUnknown from '@tabler/icons-svelte/icons/device-unknown';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconComputer from '@tabler/icons-svelte/icons/device-desktop';
	import IconPhone from '@tabler/icons-svelte/icons/device-mobile';
	import IconTablet from '@tabler/icons-svelte/icons/device-tablet';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { profileAddress, type Ask } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { DEVICES_SHOWN, type DeviceName, type SettingsAnswer } from '#lib/profile.ts';
	import { leave } from './asking.ts';

	// "Where you're signed in": this browser first, then the last used.
	interface Props {
		devices: (DeviceName & {
			id: string;
			country: string | null;
			lastSeenAt: Date;
			here: boolean;
		})[];
		/** All of them, not only the first ones. */
		all: boolean;
		ask: Ask | undefined;
		now: Date;
		answer: SettingsAnswer | undefined;
		send: (then?: () => void) => SubmitFunction;
	}
	let { devices, all, ask, now, answer, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile.devices);

	const ICONS = { computer: IconComputer, phone: IconPhone, tablet: IconTablet };
	const others = $derived(devices.filter((one) => !one.here).length);
	// One more line is shorter than a button that shows it.
	const shown = $derived(all || others <= DEVICES_SHOWN + 1 ? devices.length : DEVICES_SHOWN + 1);

	let list = $state<HTMLUListElement>();
	let title = $state<HTMLElement>();
	/** The line is gone: the focus goes to the next one, or the one above, or the title. */
	const after = (place: number) => () => {
		void tick().then(() => {
			const buttons = [...(list?.querySelectorAll<HTMLElement>('button') ?? [])];
			(buttons[place] ?? buttons.at(-1) ?? title)?.focus();
		});
	};

	const said = $derived.by(() => {
		if (!answer || !('did' in answer)) return undefined;
		if (answer.did === 'signed-out') return t.signedOut(t.name(answer.device));
		return answer.did === 'others' ? t.signedOutOthers : undefined;
	});
</script>

<section aria-labelledby="devices-title">
	<div class="heading">
		<h2 id="devices-title" bind:this={title} tabindex="-1">{t.title}</h2>
		{#if others > 0}<p>{t.hint}</p>{/if}
	</div>
	<ul bind:this={list}>
		{#each devices.slice(0, shown) as one, index (one.id)}
			{@const Icon = one.device ? ICONS[one.device] : IconUnknown}
			{@const name = t.name(one)}
			<li>
				<span class="icon"><Icon size={22} aria-hidden="true" /></span>
				<div class="text">
					<h3 id="device-{one.id}">{name}</h3>
					<MetaLine>
						{#if one.country}<span>{t.country(one.country)}</span>{/if}
						{#if one.here}
							<span class="now">{t.now}</span>
						{:else}
							<time datetime={one.lastSeenAt.toISOString()}>{t.used(one.lastSeenAt, now)}</time>
						{/if}
					</MetaLine>
				</div>
				{#if one.here}
					<p class="here">{t.here}</p>
				{:else}
					<form method="POST" action="?/signOut" use:enhance={send(after(index - 1))}>
						<input type="hidden" name="device" value={one.id} />
						<button class="text-link" aria-describedby="device-{one.id}">
							{i18n.t.header.signOut}
						</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
	<div class="result" role="status">
		{#if said}<p><IconDone size={20} aria-hidden="true" />{said}</p>{/if}
	</div>
	{#if others > 1}
		<div class="under">
			{#if ask === 'others'}
				<Asking
					question={t.askOthers(others)}
					yes={i18n.t.header.signOut}
					action="?/signOutOthers"
					cancel={profileAddress('settings', { all })}
					oncancel={() => void leave('others', all)}
					send={send(after(0))}
				/>
			{:else}
				{#if shown < devices.length}
					<a
						class="text-link"
						href={profileAddress('settings', { all: true })}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						{t.showAll(devices.length)}
					</a>
				{/if}
				<a
					class="text-link"
					id="ask-others"
					href={profileAddress('settings', { all, ask: 'others' })}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					{t.others}
				</a>
			{/if}
		</div>
	{/if}
</section>

<style>
	.heading p {
		margin-top: 4px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	h2:focus-visible {
		outline: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: 16px;
		padding-block: 14px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.icon {
		flex: none;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text-2);
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	h3 {
		font-size: 17px;
		line-height: 26px;
	}

	/* The country, or when it was used. */
	.text :global(p > :first-child::first-letter) {
		text-transform: uppercase;
	}

	.now {
		color: var(--success);
	}

	.here {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.under {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
	}

	/* The name keeps the whole line: the button goes under it. */
	@media (max-width: 700px) {
		li {
			flex-wrap: wrap;
			gap: 0 16px;
		}

		.text {
			flex-basis: calc(100% - 160px);
		}

		form {
			width: 100%;
			padding-left: 56px;
		}

		.here {
			width: 100%;
			padding-left: 60px;
		}
	}
</style>
