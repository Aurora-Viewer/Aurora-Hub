<script lang="ts">
	import IconChoice from '@tabler/icons-svelte/icons/download';
	import IconPublic from '@tabler/icons-svelte/icons/eye';
	import IconNoAds from '@tabler/icons-svelte/icons/ad-off';
	import IconNoPassword from '@tabler/icons-svelte/icons/shield-check';
	import { contactAddress, profileAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Messages } from '#lib/i18n/en.ts';
	import type { PageProps } from './$types';

	// What the hub does with what it knows. A change of what is kept, of who sees it or of who gets it
	// changes this page too, and its day.
	const CHANGED = '2026-12-24';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.privacy);

	type Privacy = Messages['privacy'];
	const SHORT: [keyof Privacy['short'], typeof IconChoice][] = [
		['password', IconNoPassword],
		['ads', IconNoAds],
		['public', IconPublic],
		['choice', IconChoice]
	];
	const keysOf = <T extends object>(all: T) => Object.keys(all) as (keyof T)[];
	const kept = $derived(
		keysOf(t.kept.rows).map((id) => {
			const row = t.kept.rows[id];
			return { id, ...row, until: 'until' in row ? row.until : t.kept.months(data.crashMonths) };
		})
	);
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{t.title}</h1>
<p class="intro">{t.intro}</p>
<p class="changed">{t.changed(CHANGED)}</p>

<ul class="short">
	{#each SHORT as [id, Icon] (id)}
		<li><Icon size={24} aria-hidden="true" />{t.short[id]}</li>
	{/each}
</ul>

<section aria-labelledby="kept-title">
	<h2 id="kept-title">{t.kept.title}</h2>
	<table>
		<thead>
			<tr>
				<th scope="col">{t.kept.what}</th>
				<th scope="col">{t.kept.why}</th>
				<th scope="col">{t.kept.seen}</th>
				<th scope="col">{t.kept.until}</th>
			</tr>
		</thead>
		<tbody>
			{#each kept as { id, what, why, seen, until } (id)}
				<tr>
					<th scope="row">{what}</th>
					<td data-says={t.kept.why}>{why}</td>
					<td data-says={t.kept.seen}>{seen}</td>
					<td data-says={t.kept.until}>{until}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="note">{t.kept.nobody}</p>
	<p class="note">{t.kept.copies}</p>
</section>

<div class="columns">
	<section aria-labelledby="others-title">
		<h2 id="others-title">{t.others.title}</h2>
		<dl class="others">
			{#each keysOf(t.others.rows) as id (id)}
				<div>
					<dt>{t.others.rows[id].name}</dt>
					<dd>{t.others.rows[id].text}</dd>
				</div>
			{/each}
		</dl>
		<p class="note">{t.others.nobody}</p>
	</section>

	<div class="side">
		<section aria-labelledby="choices-title">
			<h2 id="choices-title">{t.choices.title}</h2>
			<ul class="choices">
				<li>
					{t.choices.settings}
					<a class="text-link" href={profileAddress('settings')}>{t.choices.toSettings}</a>
				</li>
				{#if !data.noRequests}
					<li>
						{t.choices.ask}
						<a class="text-link" href={contactAddress()}>{i18n.t.footer.contact}</a>
					</li>
				{/if}
				<li>{t.choices.complain}</li>
				<li>
					{t.choices.source}
					<a
						class="text-link"
						href="https://github.com/Aurora-Viewer/Aurora-Hub"
						rel="external noopener"
					>
						{t.choices.toSource}
					</a>
				</li>
			</ul>
		</section>

		<section aria-labelledby="cookies-title">
			<h2 id="cookies-title">{t.cookies.title}</h2>
			<p>{t.cookies.intro}</p>
			<dl class="cookies">
				{#each keysOf(t.cookies.rows) as id (id)}
					<div>
						<dt>{t.cookies.rows[id].what}</dt>
						<dd>{t.cookies.rows[id].until}</dd>
					</div>
				{/each}
			</dl>
			<p class="note">{t.cookies.draft}</p>
		</section>
	</div>
</div>

<style>
	.intro {
		margin-top: 8px;
		color: var(--text-2);
	}

	.changed {
		margin-top: 4px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.short {
		display: grid;
		gap: 16px 32px;
		margin-top: 32px;
	}

	.short li {
		display: flex;
		gap: 12px;
	}

	.short :global(svg) {
		flex: none;
		margin-top: 1px;
		color: var(--violet-text);
	}

	section {
		margin-top: 56px;
	}

	table {
		width: 100%;
		margin-top: 16px;
		border-collapse: collapse;
		font-size: 16px;
		line-height: 24px;
		text-align: left;
	}

	th,
	td {
		vertical-align: top;
	}

	th {
		font-weight: 600;
	}

	td {
		color: var(--text-2);
	}

	/* On a phone, what is kept is a title, and the three answers are under it. */
	thead {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	tr,
	tbody th,
	td {
		display: block;
	}

	tbody tr {
		padding-block: 16px;
		border-top: 1px solid var(--divider);
	}

	td {
		margin-top: 4px;
	}

	td::before {
		content: attr(data-says) ' · ' / '';
		color: var(--text-3);
	}

	.note {
		max-width: 720px;
		margin-top: 16px;
		color: var(--text-2);
	}

	dl {
		display: flex;
		flex-direction: column;
		margin: 16px 0 0;
	}

	.others {
		gap: 16px;
	}

	dt {
		font-weight: 600;
	}

	dd {
		margin: 0;
		color: var(--text-2);
	}

	.choices {
		margin-top: 8px;
	}

	.choices li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding-block: 12px;
	}

	.choices li + li,
	.cookies div + div {
		border-top: 1px solid var(--divider);
	}

	.cookies div {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding-block: 10px;
		font-size: 16px;
		line-height: 24px;
	}

	.cookies dt {
		font-weight: 400;
	}

	.cookies dd {
		flex: none;
	}

	#cookies-title + p {
		margin-top: 8px;
		color: var(--text-2);
	}

	@media (min-width: 700px) {
		.short {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1000px) {
		.short {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		table {
			table-layout: fixed;
		}

		thead {
			position: static;
			clip-path: none;
		}

		tr {
			display: table-row;
		}

		th,
		tbody th,
		td {
			display: table-cell;
			margin: 0;
			padding: 14px 32px 14px 0;
			border-top: 1px solid var(--divider);
		}

		thead th {
			padding-top: 0;
			border-top: 0;
			color: var(--text-3);
			font-size: 15px;
			font-weight: 400;
		}

		td::before {
			content: none;
		}

		th:last-child,
		td:last-child {
			padding-right: 0;
		}

		th:first-child {
			width: 30%;
		}

		.columns {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 64px;
			align-items: start;
		}
	}
</style>
