<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconEmpty from '@tabler/icons-svelte/icons/calendar-event';
	import IconPrevious from '@tabler/icons-svelte/icons/chevron-left';
	import IconNext from '@tabler/icons-svelte/icons/chevron-right';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { calendarAddress, eventAddress } from '#lib/address.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import type { Happening } from '#lib/calendar.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { cityOf, monthOf, TEAM_ZONE } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { plusMonth } from '#lib/month.ts';
	import type { ActionData, PageProps } from './$types';
	import Details from './Details.svelte';
	import List from './List.svelte';
	import Month from './Month.svelte';
	import MyLink from './MyLink.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar);

	const isThisMonth = $derived(data.month === monthOf(data.today));
	/** What stays when an event is opened or closed. */
	const view = $derived({
		list: data.list,
		rows: data.rows,
		month: data.list || isThisMonth ? undefined : data.month
	});
	const toggle = (key: string) =>
		calendarAddress(
			key === data.open ? view : { ...view, month: data.list ? undefined : data.month, event: key }
		);

	/** The page as it is, with a question about the open event or without. */
	const here = (ask?: 'change' | 'remove') => calendarAddress({ ...view, event: data.open, ask });

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	type Answer = Partial<Exclude<ActionData, null>> & { failed?: true };
	let latest = $state<Answer>();
	const answer = $derived<Answer | undefined>(latest ?? form ?? undefined);
	const removed = $derived(answer?.removed);
	const made = $derived(
		answer?.link ? { link: answer.link, secure: answer.secure ?? true } : undefined
	);
	const wrong = $derived.by(() => {
		if (answer?.failed) return i18n.t.comments.failed;
		return answer?.why === 'gone' ? t.gone : undefined;
	});
	afterNavigate(() => {
		latest = {};
	});

	let status = $state<HTMLElement>();
	const send: SubmitFunction =
		({ action }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const said = result.type === 'error' ? { failed: true as const } : (result.data as Answer);
			// Its details go with it.
			if (said.removed) await goto(calendarAddress(view), { replace: true, reset: false });
			latest = said;
			await refreshAll();
			await tick();
			if (!/link$/.test(action.search)) status?.focus();
		};
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet details(event: Happening)}
	<Details {event} zone={data.zone} ask={data.ask} {here} closed={calendarAddress(view)} {send} />
{/snippet}

{#snippet list()}
	{#if data.coming.length > 0}
		<List
			events={data.coming}
			today={data.today}
			zone={data.zone}
			open={data.open}
			{toggle}
			{details}
		/>
		{#if data.more}
			<a
				class="button quiet more"
				href={calendarAddress({ ...view, rows: data.rows + ROWS_PER_PAGE })}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{i18n.t.board.showMore}
			</a>
		{/if}
	{:else}
		<EmptyList icon={IconEmpty} title={t.empty} text={t.emptyHint} />
	{/if}
{/snippet}

<div class="heading">
	<h1>{t.title}</h1>
	<a class="button" href={eventAddress({})}>{t.add}</a>
	{#if !data.known || data.zone !== TEAM_ZONE}<p>{t.zone(cityOf(data.zone))}</p>{/if}
</div>

<div class="result" class:wrong bind:this={status} tabindex="-1">
	<p role="status">
		{#if removed || answer?.undone}
			<IconDone size={20} aria-hidden="true" />{removed ? t.did.removed : t.did.undone}
		{/if}
	</p>
	{#if removed}
		<form method="POST" action="?/undo" use:enhance={send}>
			<input type="hidden" name="event" value="{removed.id}.{removed.on}" />
			<input type="hidden" name="which" value={removed.which} />
			<input type="hidden" name="at" value={removed.at.toISOString()} />
			<input type="hidden" name="until" value={removed.until ?? ''} />
			<input type="hidden" name="times" value={removed.times ?? ''} />
			<input type="hidden" name="skipped" value={removed.skipped.join(' ')} />
			<button class="text-link">{t.undo}</button>
		</form>
	{/if}
	{#if wrong}<p role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>{/if}
</div>

<div class="bar">
	{#if !data.list}
		<div class="months">
			{#each [{ months: -1, name: t.previous, icon: IconPrevious }, { months: 1, name: t.next, icon: IconNext }] as { months, name, icon: Icon } (months)}
				<a
					class="step"
					href={calendarAddress({ month: plusMonth(data.month, months) })}
					title={name}
					aria-label={name}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					<Icon size={22} aria-hidden="true" />
				</a>
			{/each}
			<h2 aria-live="polite">{t.days.month(`${data.month}-01`)}</h2>
			{#if !isThisMonth}
				<a
					class="text-link"
					href={calendarAddress()}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					{t.today}
				</a>
			{/if}
		</div>
	{/if}
	<nav aria-label={t.view}>
		{#each [false, true] as list (list)}
			<a
				href={calendarAddress({ list })}
				aria-current={data.list === list ? 'page' : undefined}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{list ? t.views.list : t.views.month}
			</a>
		{/each}
	</nav>
</div>

{#if data.list}
	{@render list()}
{:else}
	<div class="on-desktop">
		<Month
			month={data.month}
			today={data.today}
			weeks={data.weeks}
			open={data.open}
			{toggle}
			{details}
		/>
	</div>
	<div class="on-phone">{@render list()}</div>
{/if}

<section class="own">
	<MyLink linked={data.linked} {made} stopped={answer?.stopped ?? false} {send} />
</section>

<style>
	.heading {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 4px 24px;
	}

	.heading p {
		grid-area: 2 / 1;
		color: var(--text-2);
	}

	.heading .button {
		grid-area: 1 / 2 / span 2;
	}

	.result {
		min-height: 40px;
		padding-bottom: 8px;
	}

	.result:focus {
		outline: none;
	}

	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		margin-bottom: 16px;
	}

	.months {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	h2 {
		margin-inline: 8px 16px;
	}

	/* The same words as in the languages where a month has no capital. */
	h2::first-letter {
		text-transform: uppercase;
	}

	.step {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		color: var(--text-2);
	}

	.step:first-child {
		margin-left: -10px;
	}

	.step:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	nav {
		display: flex;
		gap: 4px;
		margin-left: auto;
	}

	nav a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 16px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	nav a:hover {
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	nav a[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.more {
		margin-top: 24px;
	}

	.own {
		margin-top: 56px;
	}

	.on-phone {
		display: none;
	}

	/* Seven days have no room side by side. */
	@media (max-width: 799.98px) {
		.bar,
		.on-desktop {
			display: none;
		}

		.on-phone {
			display: block;
		}
	}

	@media (max-width: 700px) {
		.heading {
			grid-template-columns: minmax(0, 1fr);
		}

		.heading .button {
			grid-area: auto;
			margin-top: 12px;
		}
	}
</style>
