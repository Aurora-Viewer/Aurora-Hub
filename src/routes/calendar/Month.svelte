<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ResolvedPathname } from '$app/types';
	import { eventAddress } from '#lib/address.ts';
	import { keyOf, titleOf, type Happening } from '#lib/calendar.ts';
	import { EVENT_LOOKS } from '#lib/components/looks.ts';
	import { monthOf } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Bar, MonthDay } from '#lib/month.ts';

	// A month at a glance. An event of several days goes over them; the others are under their day.
	interface Props {
		month: string;
		today: string;
		weeks: MonthDay[][];
		/** The event that shows its details. */
		open: string | undefined;
		/** The page with this one open, or closed when it is. */
		toggle: (key: string) => ResolvedPathname;
		details: Snippet<[Happening]>;
	}
	let { month, today, weeks, open, toggle, details }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar);
</script>

{#snippet line(event: Happening, bar?: Bar, isAgain = false)}
	{@const { icon: Icon, color } = EVENT_LOOKS[event.kind]}
	{@const key = keyOf(event)}
	<div class="event" class:bar style:--span={bar?.span}>
		<a
			href={toggle(key)}
			class:release={event.kind === 'release'}
			class:came-in={bar?.cameIn}
			class:goes-on={bar?.goesOn}
			aria-expanded={open === key}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			<Icon size={16} {color} aria-hidden="true" />
			<span class="title">{titleOf(event, t)}</span>
			{#if event.hour}<span class="hour">{event.hour}</span>{/if}
		</a>
		{#if open === key && !isAgain}<div class="details">{@render details(event)}</div>{/if}
	</div>
{/snippet}

<div class="names" aria-hidden="true">
	{#each [1, 2, 3, 4, 5, 6, 7] as number (number)}<span>{t.days.weekdayShort(number)}</span>{/each}
</div>
{#each weeks as week, turn (week[0]?.day)}
	<ol>
		{#each week as { day, bars, events }, place (day)}
			<li class:other={monthOf(day) !== month} class:late={place > 3}>
				<a
					class="day"
					href={eventAddress({ day })}
					title={t.addOn(t.days.long(day))}
					aria-label={t.addOn(t.days.long(day))}
					aria-current={day === today ? 'date' : undefined}
				>
					{Number(day.slice(8))}
				</a>
				{#each bars as bar, row (row)}
					{#if bar}{@render line(bar.event, bar, turn > 0 && bar.cameIn)}{:else}<div
							class="passing"
						></div>{/if}
				{/each}
				{#each events as event (keyOf(event))}{@render line(event)}{/each}
			</li>
		{/each}
	</ol>
{/each}

<style>
	.names,
	ol {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
	}

	.names {
		padding-block: 8px;
		border-bottom: 1px solid var(--divider);
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.names span {
		padding-left: 12px;
	}

	ol {
		border-bottom: 1px solid var(--divider);
	}

	li {
		position: relative;
		min-width: 0;
		min-height: 124px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 6px 4px 12px;
	}

	/* The number adds an event on its day. */
	.day {
		align-self: flex-start;
		min-width: 32px;
		height: 32px;
		display: grid;
		align-items: center;
		margin-bottom: 4px;
		padding-inline: 8px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.day:hover {
		background: var(--surface-2);
		text-decoration: none;
	}

	.other .day {
		color: var(--text-3);
		font-weight: 400;
	}

	.day[aria-current] {
		justify-items: center;
		padding-inline: 4px;
		background: var(--primary);
		color: var(--on-primary);
	}

	.event {
		position: relative;
		width: 100%;
	}

	.event > a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0 6px;
		padding: 4px 8px;
		border-radius: var(--radius);
		color: var(--text);
		font-size: 14px;
		line-height: 20px;
	}

	.event > a > :global(svg) {
		margin-top: 2px;
	}

	.event > a:hover,
	.event > a[aria-expanded='true'] {
		background: var(--surface-2);
		text-decoration: none;
	}

	.title {
		overflow: hidden;
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.hour {
		grid-column: 2;
		color: var(--text-3);
		font-variant-numeric: tabular-nums;
	}

	.event > .release {
		background: var(--violet-soft);
	}

	.release .title {
		font-weight: 600;
	}

	.release .hour {
		color: var(--violet-text);
	}

	/* Over its days, with the room of the days it goes over. */
	.bar {
		z-index: 1;
		width: calc(var(--span) * (100% + 8px) - 8px);
	}

	.bar > a {
		height: 28px;
		background: var(--surface-2);
	}

	.bar > a:hover,
	.bar > a[aria-expanded='true'] {
		background: var(--surface-2-hover);
	}

	.bar .title {
		display: block;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.bar .came-in {
		border-top-left-radius: 0;
		border-bottom-left-radius: 0;
	}

	.bar .goes-on {
		border-top-right-radius: 0;
		border-bottom-right-radius: 0;
	}

	.passing {
		height: 28px;
	}

	.details {
		position: absolute;
		z-index: 5;
		top: calc(100% + 6px);
		left: 0;
		width: 340px;
	}

	.late .event:not(.bar) .details {
		right: 0;
		left: auto;
	}

	/* What is open is over the rows under it. */
	.event:has(.details) {
		z-index: 5;
	}
</style>
