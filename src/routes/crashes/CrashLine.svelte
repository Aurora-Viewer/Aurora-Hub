<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import { crashesAddress } from '#lib/address.ts';
	import ByAi from '#lib/components/ByAi.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { callCrash, type CrashPlace, type CrashRow } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import CrashStatus from './CrashStatus.svelte';

	// One group of the list. A press opens it where it is.
	interface Props {
		crash: CrashRow;
		place: CrashPlace;
		/** What the AI says is under it, with its mark. */
		says: boolean;
		now: Date;
		/** Only when it is open. */
		children?: Snippet | undefined;
	}
	let { crash, place, says, now, children }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.crashes);
	const id = $derived(`crash-${String(crash.id)}`);
	const open = $derived(children !== undefined);
	const away = $derived({ ...place, group: undefined, ask: undefined });
</script>

<li class:open>
	<div class="line">
		<div class="text">
			<h3>
				<!-- The link covers the whole line. -->
				<a
					{id}
					href={crashesAddress(open ? away : { ...away, group: crash.id })}
					aria-expanded={open}
					data-sveltekit-reset="false"
				>
					{callCrash(t.kinds, crash)}
				</a>
			</h3>
			<MetaLine>
				{#if crash.byAi && !says}<ByAi />{/if}
				{#if crash.title}<span>{t.kinds[crash.kind]}</span>{/if}
				<span>{t.versions(crash.versions)}</span>
				<time datetime={crash.firstAt.toISOString()}>
					{t.first(i18n.t.ago(crash.firstAt, now))}
				</time>
				{#if crash.lastAt > crash.firstAt}
					<time datetime={crash.lastAt.toISOString()}>{t.last(i18n.t.ago(crash.lastAt, now))}</time>
				{/if}
				{#if crash.linked && !open}<span>{t.problem(crash.linked.id)}</span>{/if}
			</MetaLine>
		</div>
		<!-- Once it is open, the status is beside the decisions. -->
		{#if !open}<p class="status"><CrashStatus state={crash.state} /></p>{/if}
		<p class="count">
			{t.reports(crash.reports)}
			{#if place.version}<span>{t.inVersion(place.version)}</span>{/if}
		</p>
		<span class="chevron"><IconChevron size={20} aria-hidden="true" /></span>
	</div>
	{@render children?.()}
</li>

<style>
	li {
		padding: 0 16px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	li:hover,
	.open {
		background: var(--surface);
	}

	.open {
		/* What it says stays where it was. */
		margin: 8px -8px;
		padding: 8px 24px 24px;
	}

	.line {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 210px 130px 20px;
		align-items: center;
		gap: 4px 24px;
		padding-block: 16px;
	}

	.open .line {
		grid-template-columns: minmax(0, 1fr) 130px 20px;
	}

	h3 {
		font-size: 17px;
		line-height: 26px;
		overflow-wrap: anywhere;
	}

	h3 a {
		color: var(--text);
		scroll-margin-top: 32px;
	}

	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.status {
		font-size: 15px;
		line-height: 22px;
	}

	.count {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.count span {
		display: block;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		font-weight: 400;
	}

	.chevron {
		display: flex;
		color: var(--text-2);
	}

	.open .chevron {
		transform: rotate(180deg);
	}

	@media (max-width: 900px) {
		.line,
		.open .line {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.text {
			grid-column: 1;
		}

		.chevron {
			grid-area: 1 / 2;
			align-self: start;
			margin-top: 3px;
		}

		.count {
			grid-row: 2;
			text-align: left;
		}

		.count span {
			display: inline;
		}

		.status {
			grid-row: 3;
		}
	}

	@media (max-width: 700px) {
		li {
			padding-inline: 0;
		}

		li:hover:not(.open) {
			background: transparent;
		}

		.open {
			margin-inline: -16px;
			padding: 4px 16px 20px;
		}
	}
</style>
