<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ResolvedPathname } from '$app/types';
	import { keyOf, titleOf, type Happening } from '#lib/calendar.ts';
	import { EVENT_LOOKS } from '#lib/components/looks.ts';
	import { sayHours } from '#lib/components/when.ts';
	import { monthOf, plusDays, weekdayOf } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// What comes, week by week and then month by month: the only calendar of a phone.
	interface Props {
		events: Happening[];
		today: string;
		zone: string;
		/** The event that shows its details. */
		open: string | undefined;
		/** The page with this one open, or closed when it is. */
		toggle: (key: string) => ResolvedPathname;
		details: Snippet<[Happening]>;
	}
	let { events, today, zone, open, toggle, details }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar);

	/** One that has begun days ago is there today. */
	const dayOf = (event: Happening) => (event.from < today ? today : event.from);
	const sunday = $derived(plusDays(today, 7 - weekdayOf(today)));
	const nameOf = (day: string) => {
		if (day <= sunday) return t.thisWeek;
		return day <= plusDays(sunday, 7) ? t.nextWeek : t.days.month(monthOf(day) + '-01');
	};
	const groups = $derived(Map.groupBy(events, (event) => nameOf(dayOf(event))));

	const sayDay = (event: Happening) => {
		const day = dayOf(event);
		if (day === today) return t.today;
		return day === plusDays(today, 1) ? t.tomorrow : t.days.short(day);
	};
	const sayTime = (event: Happening) =>
		event.from === event.to ? sayHours(event, zone, i18n.t) : t.until(t.days.short(event.to));
</script>

{#each groups as [name, inIt] (name)}
	<section aria-label={name}>
		<h2>{name}</h2>
		<ul>
			{#each inIt as event, place (keyOf(event))}
				{@const { icon: Icon, color } = EVENT_LOOKS[event.kind]}
				{@const key = keyOf(event)}
				{@const before = inIt[place - 1]}
				{@const again = before !== undefined && dayOf(before) === dayOf(event)}
				<li>
					<a
						href={toggle(key)}
						aria-expanded={open === key}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						<span class="day"><span class:read-out={again}>{sayDay(event)}</span></span>
						<span class="hours">{sayTime(event)}</span>
						<Icon size={20} {color} aria-hidden="true" />
						<span class="title" class:release={event.kind === 'release'}>{titleOf(event, t)}</span>
					</a>
					{#if open === key}<div class="details">{@render details(event)}</div>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/each}

<style>
	section + :global(section) {
		margin-top: 40px;
	}

	h2 {
		margin-bottom: 4px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	li > a {
		display: grid;
		grid-template-columns: 140px 160px auto minmax(0, 1fr);
		align-items: start;
		gap: 0 12px;
		margin-inline: -16px;
		padding: 13px 16px;
		border-radius: var(--radius-card);
		color: var(--text);
	}

	li > a > :global(svg) {
		margin-top: 3px;
	}

	li > a:hover {
		background: var(--surface);
		text-decoration: none;
	}

	.day {
		color: var(--text-2);
		font-size: 15px;
	}

	.title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.release {
		color: var(--violet-text);
	}

	.hours {
		color: var(--text-3);
		font-size: 15px;
		font-variant-numeric: tabular-nums;
	}

	.details {
		max-width: 480px;
		margin: 0 0 16px 324px;
	}

	@media (max-width: 700px) {
		li > a {
			grid-template-columns: 92px auto minmax(0, 1fr);
			gap: 0 10px;
			margin-inline: -8px;
			padding-inline: 8px;
		}

		/* Under the title. */
		.hours {
			grid-area: 2 / 3;
			line-height: 22px;
		}

		.details {
			margin-left: 0;
		}
	}
</style>
