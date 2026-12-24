<script lang="ts">
	import IconRelease from '@tabler/icons-svelte/icons/rocket';
	import { calendarAddress, eventAddress } from '#lib/address.ts';
	import { keyOf } from '#lib/calendar.ts';
	import { sayDays, sayHours, sayThere } from '#lib/components/when.ts';
	import { cityOf, clockAt } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { leftUntil, shareOf, type Cycle, type Version } from '#lib/releases.ts';

	// When the next release is, and where we are in its two weeks.
	interface Props {
		cycle: Cycle | undefined;
		zone: string;
		/** The hours are theirs, and not the team's. */
		known: boolean;
		/** The day to propose when there is no release, for who opens the calendar. */
		plan: string | undefined;
		release: Version | null | undefined;
		beta: Version | null | undefined;
		/** When the page was made. */
		at: Date;
	}
	let { cycle, zone, known, plan, release, beta, at }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.releases);
	const days = $derived(i18n.t.calendar.days);

	// By the server's clock: that of a PC can be wrong.
	// A value of its own: the bell gives the page its data again, and the clock would go back.
	const made = $derived(at.getTime());
	let now = $derived(new Date(made));
	$effect(() => {
		const ahead = made - performance.now();
		const timer = setInterval(() => (now = new Date(ahead + performance.now())), 10_000);
		return () => clearInterval(timer);
	});

	const weeks = $derived(
		cycle && [
			{ name: t.opens, from: cycle.opens, to: cycle.candidate },
			{ name: t.candidate, from: cycle.candidate, to: cycle.release.at }
		]
	);
	const versions = $derived(
		[
			{ name: t.latest, version: release },
			{ name: t.beta, version: beta }
		].flatMap(({ name, version }) => (version ? [{ name, version }] : []))
	);
	const dayOf = (then: Date) => days.short(clockAt(then, zone).day);
	const there = $derived(
		known ? cycle && sayThere(cycle.release, i18n.t) : i18n.t.calendar.zone(cityOf(zone))
	);
</script>

<section aria-labelledby="next-title">
	<div class="top">
		{#if cycle}
			{@const { release: next } = cycle}
			<div class="when">
				<h2 id="next-title">{t.next}</h2>
				<p class="left">{next.at > now ? t.left(leftUntil(next.at, now)) : t.now}</p>
				<p class="day">
					{#if plan}
						<a href={calendarAddress({ event: keyOf(next) })} title={t.inCalendar}>
							{sayDays(next, i18n.t)} · {sayHours(next, zone, i18n.t)}
						</a>
					{:else}
						{sayDays(next, i18n.t)} · {sayHours(next, zone, i18n.t)}
					{/if}
				</p>
				{#if there}<p class="there">{there}</p>{/if}
			</div>
		{:else}
			<div class="when">
				<h2 id="next-title">{t.none}</h2>
				<p class="hint">{t.noneHint}</p>
				{#if plan}
					<a class="button" href={eventAddress({ day: plan, kind: 'release' })}>{t.plan}</a>
				{/if}
			</div>
		{/if}
		{#if versions.length > 0}
			<dl>
				{#each versions as { name, version } (name)}
					<div>
						<dt>{name}</dt>
						<dd>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on GitHub -->
							<a href={version.address} target="_blank" rel="external noopener">{version.name}</a>
							<span>{dayOf(new Date(version.at))}</span>
						</dd>
					</div>
				{/each}
			</dl>
		{/if}
	</div>

	{#if weeks}
		<ol aria-label={t.cycle}>
			{#each weeks as { name, from, to } (name)}
				{@const share = shareOf(from, to, now)}
				{@const isNow = now >= from && now < to}
				<li aria-current={isNow ? 'step' : undefined}>
					<p class="name">{name}</p>
					<p class="from">{dayOf(from)}</p>
					<div class="bar" style:--share={share}>
						{#if share > 0}<span class="done"></span>{/if}
						{#if isNow}<span class="today" class:before={share > 0.5}>{t.today}</span>{/if}
					</div>
				</li>
			{/each}
			<li class="end" aria-hidden="true"><IconRelease size={22} /></li>
		</ol>
	{/if}
</section>

<style>
	section {
		margin-top: 28px;
		padding: 32px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 24px 48px;
	}

	.when {
		min-width: 0;
	}

	h2 {
		color: var(--text-2);
		font-size: 17px;
		line-height: 26px;
	}

	.left {
		margin-top: 4px;
		font-size: clamp(36px, 4vw, 52px);
		line-height: 1.15;
		font-weight: 700;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}

	.day {
		margin-top: 8px;
		color: var(--text-2);
	}

	/* French writes its days small. */
	.day::first-letter,
	.day a::first-letter {
		text-transform: uppercase;
	}

	.day a {
		display: inline-block;
		color: inherit;
	}

	.there {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.hint {
		margin-top: 4px;
		color: var(--text-2);
	}

	.when .button {
		margin-top: 20px;
	}

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 16px 40px;
		margin: 0;
	}

	dt {
		color: var(--text-3);
		font-size: 15px;
		line-height: 26px;
	}

	dd {
		display: flex;
		flex-direction: column;
		margin: 0;
	}

	dd a {
		color: var(--text);
		font-size: 19px;
		line-height: 28px;
		font-weight: 600;
	}

	dd span {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	ol {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 48px;
		gap: 4px;
		margin-top: 36px;
		padding: 0;
		list-style: none;
	}

	li:not(.end) {
		min-width: 0;
		display: grid;
		grid-template-rows: auto 48px auto;
		gap: 8px;
	}

	.name {
		color: var(--text-3);
		font-weight: 600;
	}

	[aria-current] .name {
		color: var(--text);
	}

	.bar {
		grid-row: 2;
		position: relative;
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--surface-2-hover);
	}

	.from {
		grid-row: 3;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.done {
		position: absolute;
		inset: 0 auto 0 0;
		width: calc(var(--share) * 100%);
		background: linear-gradient(90deg, var(--primary-hover), var(--primary));
	}

	/* The week that is over steps back. */
	li:not([aria-current]) .done {
		opacity: 0.5;
	}

	/* A white mark where we are, with its word on the side that has room. */
	.today {
		position: absolute;
		inset-block: 0;
		left: calc(var(--share) * 100%);
		display: flex;
		align-items: center;
		padding-inline: 12px;
		border-left: 2px solid var(--text);
		font-size: 15px;
		font-weight: 600;
		white-space: nowrap;
	}

	.today.before {
		right: calc((1 - var(--share)) * 100%);
		left: auto;
		border-right: 2px solid var(--text);
		border-left: 0;
	}

	/* Beside the bars, under the height of a name. */
	.end {
		align-self: start;
		margin-top: 34px;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	/* One week under the other, the day beside its name. */
	@media (max-width: 700px) {
		section {
			padding: 24px 20px;
		}

		ol {
			grid-template-columns: minmax(0, 1fr);
			gap: 20px;
			margin-top: 28px;
		}

		li:not(.end) {
			grid-template: 'name from' auto 'bar bar' 40px / 1fr auto;
			align-items: end;
		}

		.name {
			grid-area: name;
			line-height: 22px;
		}

		.from {
			grid-area: from;
		}

		.bar {
			grid-area: bar;
			align-self: stretch;
		}

		.end {
			display: none;
		}
	}
</style>
