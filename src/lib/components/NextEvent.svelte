<script lang="ts">
	import IconCalendar from '@tabler/icons-svelte/icons/calendar-event';
	import { calendarAddress } from '#lib/address.ts';
	import { keyOf, titleOf, type Reminder } from '#lib/calendar.ts';
	import { cityOf, TEAM_ZONE } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// The next event of the calendar, in the header and in the phone's menu: a reminder, never a banner.
	interface Props {
		next: Reminder;
		/** The hour is theirs, and not the team's. */
		known: boolean;
	}
	let { next, known }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar);
	const when = $derived.by(() => {
		if (next.now) return t.reminder.now;
		const said = t.reminder.when(next.inDays, next.hour);
		return known || !next.hour || next.inDays > 1 ? said : `${said} (${cityOf(TEAM_ZONE)})`;
	});
</script>

<a href={calendarAddress({ event: keyOf(next) })}>
	<IconCalendar size={20} aria-hidden="true" />
	<span class="read-out">{t.reminder.label}:</span>
	<span class="name">{titleOf(next, t)}</span>
	<span class="when">{when}</span>
</a>

<style>
	a {
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding-inline: 12px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 15px;
		line-height: 20px;
	}

	a:hover {
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	a > :global(svg) {
		color: var(--text-3);
	}

	.name {
		min-width: 0;
		overflow: hidden;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.when {
		flex: none;
		color: var(--text-3);
		font-variant-numeric: tabular-nums;
	}
</style>
