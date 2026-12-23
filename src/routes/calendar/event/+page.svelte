<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import { calendarAddress } from '#lib/address.ts';
	import {
		EVENT_KINDS,
		LENGTHS,
		LONGEST_EVENT_TEXT,
		LONGEST_EVENT_TITLE,
		planOf,
		type Draft
	} from '#lib/calendar.ts';
	import { EVENT_LOOKS } from '#lib/components/looks.ts';
	import { cityOf, clockAt, instantOf, plusDays, TEAM_ZONE } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { daysOf, MOST_EVERY, MOST_TIMES, RHYTHMS, UNITS } from '#lib/repeat.ts';
	import type { ActionData, PageProps } from './$types';

	// Each field shows when it means something, by the styles alone: the form is the same without
	// JavaScript. What it comes to is said beside it while one types.
	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar);
	const f = $derived(t.form);

	const draft = $state<Draft>(untrack(() => ({ ...(form?.draft ?? data.draft) })));
	const kinds = $derived(
		// A day away is one's own.
		EVENT_KINDS.filter(
			(kind) => kind !== 'away' || kind === data.draft.kind || (data.changed?.mine ?? true)
		)
	);
	const kind = $derived(EVENT_KINDS.find((one) => one === draft.kind) ?? 'meeting');
	const zones = $derived([...new Set([TEAM_ZONE, data.zone, data.draft.zone])]);

	/** What will be kept, as long as nothing is wrong. */
	const plan = $derived.by(() => {
		const read = planOf($state.snapshot(draft));
		return 'plan' in read ? read.plan : undefined;
	});
	const SHOWN = 5;
	/** Its first days, and one more to know that it goes on. */
	const days = $derived(
		plan
			? daysOf(plan.day, plan.repeat, plan.day, plusDays(plan.day, 4000)).slice(0, SHOWN + 1)
			: []
	);
	/** The first one, by their own clock when it says something else. */
	const forThem = $derived.by(() => {
		if (!plan?.time || plan.zone === data.zone) return undefined;
		const here = clockAt(instantOf(plan.day, plan.time, plan.zone), data.zone);
		if (here.day === plan.day && here.time === plan.time) return undefined;
		return f.forYou(`${t.days.short(here.day)} ${here.time}`, cityOf(data.zone));
	});

	type Refused = Exclude<ActionData, null>;
	let answer = $state<Refused | 'failed'>();
	let sending = $state(false);
	const wrong = $derived(typeof answer === 'string' ? undefined : (answer ?? form)?.wrong);
	const error = $derived.by(() => {
		if (answer === 'failed') return i18n.t.comments.failed;
		return wrong === 'gone' ? t.gone : undefined;
	});
	let whole = $state<HTMLFormElement>();
</script>

<svelte:head>
	<title>{data.changed ? f.change : t.add} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet wrongLine(field: Exclude<typeof wrong, 'gone' | undefined>)}
	{#if wrong === field}
		<p id="{field}-error" class="error" role="alert">
			<IconAlert size={20} aria-hidden="true" />{f.wrong[field]}
		</p>
	{/if}
{/snippet}

<a class="text-link back" href={calendarAddress()}>
	<IconBack size={20} aria-hidden="true" />{t.title}
</a>
<h1>{data.changed ? f.change : t.add}</h1>
{#if data.changed?.which}<p class="some">{f.some[data.changed.which]}</p>{/if}

<div class="columns">
	<form
		bind:this={whole}
		method="POST"
		oninput={() => (answer = undefined)}
		use:enhance={({ cancel }) => {
			if (sending) return cancel();
			sending = true;
			return async ({ result, update }) => {
				sending = false;
				if (result.type === 'failure') answer = result.data as Refused;
				else if (result.type === 'error') answer = 'failed';
				else return update();
				await tick();
				whole?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			};
		}}
	>
		<fieldset class="kinds">
			<legend>{f.kind}</legend>
			{#each kinds as one (one)}
				{@const { icon: Icon } = EVENT_LOOKS[one]}
				<label class="chip">
					<input class="read-out" type="radio" name="kind" value={one} bind:group={draft.kind} />
					<Icon size={20} aria-hidden="true" />{t.kinds[one]}
				</label>
			{/each}
		</fieldset>

		<div class="field title">
			<label for="title">{f.title}</label>
			<input
				id="title"
				name="title"
				type="text"
				autocomplete="off"
				maxlength={LONGEST_EVENT_TITLE}
				placeholder={f.titleExample}
				bind:value={draft.title}
				aria-describedby="title-hint"
			/>
			<p id="title-hint" class="hint">{f.titleHint(t.kinds[kind])}</p>
		</div>

		<div class="line">
			<div class="field">
				<label for="day">
					<span class="one-day">{f.day}</span><span class="first-day">{f.firstDay}</span>
				</label>
				<input
					id="day"
					name="day"
					type="date"
					required
					bind:value={draft.day}
					aria-invalid={wrong === 'day'}
					aria-describedby={wrong === 'day' ? 'day-error' : undefined}
				/>
			</div>
			<div class="field with-hour">
				<label for="time">{zones.length > 1 ? f.time : f.timeIn(cityOf(TEAM_ZONE))}</label>
				<input
					id="time"
					name="time"
					type="time"
					bind:value={draft.time}
					aria-invalid={wrong === 'time'}
					aria-describedby={wrong === 'time' ? 'time-error' : undefined}
				/>
			</div>
			<div class="field with-length">
				<label for="minutes">{f.lasts}</label>
				<select id="minutes" name="minutes" bind:value={draft.minutes}>
					{#each LENGTHS as minutes (minutes)}
						<option value={String(minutes)}>{t.length(minutes)}</option>
					{/each}
				</select>
			</div>
			<div class="field with-days">
				<label for="last">{f.lastDay}</label>
				<input
					id="last"
					name="last"
					type="date"
					bind:value={draft.last}
					aria-invalid={wrong === 'last'}
					aria-describedby={wrong === 'last' ? 'last-error last-hint' : 'last-hint'}
				/>
				<p id="last-hint" class="hint">{f.lastDayHint}</p>
			</div>
			{#if zones.length > 1}
				<div class="field with-hour">
					<label for="zone">{f.zone}</label>
					<select id="zone" name="zone" bind:value={draft.zone}>
						{#each zones as zone (zone)}<option value={zone}>{cityOf(zone)}</option>{/each}
					</select>
				</div>
			{:else}
				<input type="hidden" name="zone" value={TEAM_ZONE} />
			{/if}
		</div>
		{@render wrongLine('day')}
		{@render wrongLine('time')}
		{@render wrongLine('last')}
		<label class="check">
			<input type="checkbox" name="whole" value="yes" bind:checked={draft.whole} />{f.whole}
		</label>

		{#if !data.changed?.alone}
			<div class="line">
				<div class="field">
					<label for="repeat">{f.repeat}</label>
					<select id="repeat" name="repeat" bind:value={draft.repeat}>
						{#each RHYTHMS as name (name)}<option value={name}>{f.rhythms[name]}</option>{/each}
					</select>
				</div>
				<div class="field if-custom">
					<label for="every">{f.every}</label>
					<span class="two">
						<input
							id="every"
							name="every"
							type="number"
							min="1"
							max={MOST_EVERY}
							bind:value={() => draft.every, (typed) => (draft.every = String(typed ?? ''))}
							aria-invalid={wrong === 'every'}
							aria-describedby={wrong === 'every' ? 'every-error' : undefined}
						/>
						<select name="unit" aria-label={f.every} bind:value={draft.unit}>
							{#each UNITS as unit (unit)}<option value={unit}>{f.units[unit]}</option>{/each}
						</select>
					</span>
				</div>
				<fieldset class="weekdays">
					<legend>{f.on}</legend>
					{#each [1, 2, 3, 4, 5, 6, 7] as number (number)}
						<label class="chip">
							<input
								class="read-out"
								type="checkbox"
								name="weekday"
								value={String(number)}
								aria-label={t.days.weekday(number)}
								bind:group={draft.weekdays}
							/>
							{t.days.weekdayShort(number)}
						</label>
					{/each}
				</fieldset>
				<div class="field if-repeats">
					<label for="ends">{f.ends}</label>
					<select id="ends" name="ends" bind:value={draft.ends}>
						{#each ['never', 'day', 'times'] as const as end (end)}
							<option value={end}>{f.endings[end]}</option>
						{/each}
					</select>
				</div>
				<div class="field if-until">
					<label for="until">{f.until}</label>
					<input
						id="until"
						name="until"
						type="date"
						bind:value={draft.until}
						aria-invalid={wrong === 'until'}
						aria-describedby={wrong === 'until' ? 'until-error' : undefined}
					/>
				</div>
				<div class="field if-times">
					<label for="times">{f.times}</label>
					<input
						id="times"
						name="times"
						type="number"
						min="1"
						max={MOST_TIMES}
						bind:value={() => draft.times, (typed) => (draft.times = String(typed ?? ''))}
						aria-invalid={wrong === 'times'}
						aria-describedby={wrong === 'times' ? 'times-error' : undefined}
					/>
				</div>
			</div>
			{@render wrongLine('every')}
			{@render wrongLine('until')}
			{@render wrongLine('times')}
		{/if}

		<div class="field">
			<label for="text">{f.text}</label>
			<textarea
				id="text"
				name="text"
				rows="3"
				maxlength={LONGEST_EVENT_TEXT}
				bind:value={draft.text}
				aria-invalid={wrong === 'text'}
				aria-describedby={wrong === 'text' ? 'text-error text-hint' : 'text-hint'}></textarea>
			<p id="text-hint" class="hint">{f.textHint}</p>
			{@render wrongLine('text')}
		</div>

		{#if error}
			<p class="error" role="alert"><IconAlert size={20} aria-hidden="true" />{error}</p>
		{/if}
		<div class="actions">
			<button class="button" aria-disabled={sending}>{f.save}</button>
			<a class="button quiet" href={calendarAddress()}>{t.cancel}</a>
		</div>
	</form>

	{#if plan && (plan.repeat || forThem)}
		<aside aria-labelledby="dates-title">
			<h2 id="dates-title">{f.dates}</h2>
			{#if plan.repeat}<p>{t.repeats(plan.repeat, plan.day)}</p>{/if}
			<ul>
				{#each days.slice(0, SHOWN) as day (day)}
					<li>
						{t.days.short(day)}
						{#if plan.days > 1}– {t.days.short(plusDays(day, plan.days - 1))}{/if}
						{#if plan.time}<span>{plan.time}</span>{/if}
					</li>
				{/each}
			</ul>
			{#if days.length > SHOWN}<p>{f.more}</p>{/if}
			{#if forThem}<p>{forThem}</p>{/if}
		</aside>
	{/if}
</div>

<style>
	.back {
		margin-top: -16px;
	}

	.some {
		margin-top: 4px;
		color: var(--text-2);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 40px;
		margin-top: 28px;
	}

	form {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	fieldset {
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 8px;
		padding: 0;
	}

	legend,
	.field label {
		font-weight: 600;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		position: relative;
		min-height: 48px;
		padding-inline: 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	.weekdays {
		flex: 1 0 100%;
	}

	.weekdays .chip {
		justify-content: center;
		min-width: 60px;
		padding-inline: 10px;
	}

	.chip:hover {
		border-color: var(--border-hover);
		color: var(--text);
	}

	.chip:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.chip:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}

	.line > .field {
		flex: 0 1 208px;
	}

	.line > .if-custom {
		flex-basis: 232px;
	}

	.field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.check {
		align-self: flex-start;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		margin-block: -16px -8px;
		cursor: pointer;
	}

	:is(input:not([type='checkbox'], [type='radio']), select, textarea) {
		display: block;
		width: 100%;
		min-height: 52px;
		padding: 12px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	.line :is(input, select) {
		height: 52px;
	}

	select {
		padding-left: 12px;
		cursor: pointer;
	}

	option {
		background: var(--surface);
	}

	.field textarea {
		min-height: 104px;
		max-height: 60vh;
		resize: vertical;
		field-sizing: content;
	}

	:is(input:not([type='checkbox'], [type='radio']), select, textarea):hover {
		border-color: var(--border-hover);
	}

	:is(input:not([type='checkbox'], [type='radio']), select, textarea):focus {
		border-color: var(--violet);
	}

	[aria-invalid='true'] {
		border-color: var(--danger);
	}

	::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	.two {
		display: grid;
		grid-template-columns: 80px minmax(0, 1fr);
		gap: 8px;
	}

	/* A release has an hour, days away have none, and the others are as one likes. */
	form:has([value='release']:checked, [value='away']:checked) .check,
	form:has([value='release']:checked, [value='candidate']:checked) .with-length,
	form:has([value='away']:checked) :is(.title, .with-hour, .with-length),
	form:has([name='whole']:checked):not(:has([value='release']:checked))
		:is(.with-hour, .with-length),
	form:not(:has([value='away']:checked, [name='whole']:checked)) :is(.with-days, .first-day),
	form:has([value='release']:checked) :is(.with-days, .first-day),
	form:has([value='away']:checked, [name='whole']:checked):not(:has([value='release']:checked))
		.one-day {
		display: none;
	}

	/* An event that comes back says how often, and until when. */
	form:has([name='repeat'] [value='never']:checked) :is(.if-repeats, .if-until, .if-times),
	form:not(:has([name='repeat'] [value='custom']:checked)) :is(.if-custom, .weekdays),
	form:not(:has([name='unit'] [value='week']:checked)) .weekdays,
	form:not(:has([name='ends'] [value='day']:checked)) .if-until,
	form:not(:has([name='ends'] [value='times']:checked)) .if-times {
		display: none;
	}

	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-top: -12px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	aside {
		display: flex;
		flex-direction: column;
		gap: 12px;
		color: var(--text-2);
	}

	aside h2 {
		color: var(--text);
		font-size: 17px;
		line-height: 26px;
	}

	aside p {
		font-size: 15px;
		line-height: 22px;
	}

	li {
		padding-block: 6px;
		color: var(--text);
		font-size: 16px;
		line-height: 24px;
	}

	li span {
		margin-left: 8px;
		color: var(--text-3);
		font-variant-numeric: tabular-nums;
	}

	@media (min-width: 1100px) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 320px;
			gap: 48px;
			align-items: start;
		}
	}

	@media (max-width: 700px) {
		.line > .field {
			flex: 1 1 140px;
		}

		/* A choice is longer than a day or an hour. */
		.line > .field:has(select) {
			flex-basis: 100%;
		}

		.weekdays {
			gap: 4px;
		}

		.weekdays .chip {
			flex: 1 1 0;
			min-width: 0;
			padding-inline: 0;
			font-size: 15px;
		}

		.actions .button {
			flex: 1 1 auto;
		}
	}
</style>
