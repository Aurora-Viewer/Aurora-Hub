<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconOutside from '@tabler/icons-svelte/icons/external-link';
	import IconLock from '@tabler/icons-svelte/icons/lock';
	import IconUnlock from '@tabler/icons-svelte/icons/lock-open';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconRemove from '@tabler/icons-svelte/icons/trash';
	import { postAddress, postingAddress, taskAddress, testAddress } from '#lib/address.ts';
	import ColumnLabel from '#lib/components/ColumnLabel.svelte';
	import { NO_VERDICT, VERDICT_LOOKS } from '#lib/components/looks.ts';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import VerdictLabel from '#lib/components/VerdictLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { isTaskOver } from '#lib/tasks.ts';
	import { isLate, type AnswerRefused, type TestDid, type TestPage } from '#lib/tests.ts';
	import AnswerBox from './AnswerBox.svelte';

	// What to try it with, by when, who tries it, and how it went for whoever looks. The server asks for
	// the rights again: +page.server.ts.
	interface Props {
		test: TestPage;
		/** The pull request its steps come from, on GitHub. */
		pull: string | undefined;
		mayChange: boolean;
		now: Date;
		/** They want to change the answer they gave. */
		again: boolean;
		done: TestDid | undefined;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: AnswerRefused | undefined;
		stale: boolean;
		ondone: (done: TestDid | undefined) => void;
	}
	let { test, pull, mayChange, now, again, done, refused, stale, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);

	const mine = $derived(test.answers.find((one) => one.mine));
	const asks = $derived(test.mayAnswer && (!mine || mine.earlier || again || !!refused));
	const said = $derived.by(() => {
		if (done === 'answered') return t.sent;
		if (done === 'closed') return t.didClose;
		if (done === 'opened') return t.didOpen;
		return done && t[done];
	});
	let wrong = $derived(stale ? t.stale : undefined);

	let whole = $state<HTMLElement>();
	async function focusOn(what: string) {
		await tick();
		whole?.querySelector<HTMLElement>(what)?.focus();
	}

	/** Its button is gone: the one that takes its place gets the focus. */
	const send =
		(next: string): SubmitFunction =>
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect' || result.type === 'error') return update();
			await refreshAll();
			wrong = result.type === 'failure' ? t.stale : undefined;
			ondone(result.type === 'success' ? (result.data as { done: TestDid }).done : undefined);
			await focusOn(next);
		};
	async function cancel() {
		await goto(testAddress(test.id), { replace: true, reset: false });
		await focusOn('.change');
	}
</script>

{#snippet fact(words: string)}
	{#if test.link}
		<a class="outside" href={test.link} target="_blank" rel="external noopener noreferrer">
			{words}<IconOutside size={16} aria-hidden="true" />
		</a>
	{:else}
		{words}
	{/if}
{/snippet}

<div bind:this={whole} class="side">
	<h2 class="read-out">{t.about}</h2>
	{#if test.good}
		<div class="good">
			<p><IconDone size={20} aria-hidden="true" />{t.good}</p>
			{#if test.task && !isTaskOver(test.task.column)}
				<form method="POST" action="?/move" use:enhance={send('.actions :is(a, button)')}>
					<input type="hidden" name="from" value={test.task.column} />
					<button class="button">{t.move}</button>
				</form>
			{/if}
		</div>
	{/if}

	{#if said || wrong}
		<div class="did">
			<p class="result" role="status">
				{#if said && !wrong}<IconDone size={20} aria-hidden="true" />{said}{/if}
			</p>
			{#if wrong}
				<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
			{/if}
		</div>
	{/if}

	{#if test.build || test.link || test.due || pull || test.task || test.post}
		<dl>
			{#if test.build || test.link}
				<div>
					<dt>{t.build}</dt>
					<dd>{@render fact(test.build ?? new URL(test.link ?? '').hostname)}</dd>
				</div>
			{/if}
			{#if test.due}
				{@const late = !test.closed && isLate(test.due, now)}
				{@const due = i18n.t.day(new Date(test.due), now)}
				<div>
					<dt>{t.day}</dt>
					<dd class:late>{late ? t.overdue(due) : due}</dd>
				</div>
			{/if}
			{#if test.task}
				<div>
					<dt>{t.task}</dt>
					<dd>
						<a class="about" href={taskAddress(test.task.id)}>{test.task.title}</a>
						<ColumnLabel column={test.task.column} />
					</dd>
				</div>
			{/if}
			{#if test.post}
				<div>
					<dt>{t.post}</dt>
					<dd>
						<a class="about" href={postAddress(test.post)}>{test.post.title}</a>
						<StatusLabel post={test.post} />
					</dd>
				</div>
			{/if}
			{#if pull}
				<div>
					<dt>{t.pull}</dt>
					<dd><a href={pull} target="_blank" rel="external noopener">#{test.pull}</a></dd>
				</div>
			{/if}
		</dl>
	{/if}

	{#if asks}
		{#key test.id}
			<AnswerBox
				{test}
				{mine}
				{refused}
				ondone={() => {
					ondone('answered');
					return focusOn('.report, .change');
				}}
				oncancel={cancel}
			/>
		{/key}
	{:else if mine && !mine.earlier}
		<section class="mine" aria-labelledby="mine">
			<h3 id="mine">{t.yours}</h3>
			<p><VerdictLabel verdict={mine.verdict} /></p>
			{#if mine.verdict === 'failed' && !page.data.readOnly}
				<a
					class="button quiet report"
					href={postingAddress({ kind: 'problem', title: test.title, test: test.id })}
					aria-describedby="report-hint"
				>
					{t.report}
				</a>
				<p id="report-hint" class="hint">{t.reportHint}</p>
			{/if}
			{#if test.mayAnswer}
				<a
					class="text-link change"
					href={testAddress(test.id, 'answer')}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					<IconPencil size={20} aria-hidden="true" />{t.change}
				</a>
			{/if}
		</section>
	{/if}

	<section aria-labelledby="asked">
		<h3 id="asked">{t.asked}</h3>
		<ul>
			{#each test.asked as one ('group' in one ? one.group : one.person.id)}
				{@const { icon: Icon, color } = one.verdict ? VERDICT_LOOKS[one.verdict] : NO_VERDICT}
				<li>
					<span style:color><Icon size={18} aria-hidden="true" /></span>
					{'group' in one ? t.groups[one.group] : one.person.username}
					<span class="read-out">
						({one.verdict ? t.verdicts[one.verdict] : t.noAnswer})
					</span>
				</li>
			{/each}
		</ul>
	</section>

	{#if mayChange}
		<div class="actions">
			<form
				method="POST"
				action={test.closed ? '?/open' : '?/close'}
				use:enhance={send('.actions button')}
			>
				<button class="text-link">
					{#if test.closed}
						<IconUnlock size={20} aria-hidden="true" />{t.reopen}
					{:else}
						<IconLock size={20} aria-hidden="true" />{t.close}
					{/if}
				</button>
			</form>
			<form method="POST" action="?/remove" use:enhance>
				<button class="text-link"><IconRemove size={20} aria-hidden="true" />{t.remove}</button>
			</form>
		</div>
	{/if}
</div>

<style>
	.side {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.good {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.good p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--success);
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.good p > :global(svg) {
		margin-top: 2px;
	}

	.good .button {
		width: 100%;
		min-height: 48px;
		font-size: 16px;
	}

	.did .result {
		flex-wrap: nowrap;
		align-items: flex-start;
		gap: 8px;
	}

	.did .result > :global(svg) {
		margin-top: 2px;
	}

	h3 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.mine {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
	}

	.report {
		width: 100%;
		min-height: 48px;
		margin-top: 6px;
		font-size: 16px;
	}

	.hint {
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	dl {
		display: grid;
		gap: 12px;
		margin: 0;
		font-size: 15px;
		line-height: 22px;
	}

	dt {
		color: var(--text-2);
		font-weight: 600;
	}

	dd {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.about {
		color: var(--text);
		font-weight: 600;
	}

	.outside {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.late {
		color: var(--warn);
		font-weight: 600;
	}

	ul {
		display: grid;
		gap: 6px;
		margin-top: 6px;
	}

	li {
		display: grid;
		grid-template-columns: 18px minmax(0, 1fr);
		align-items: start;
		gap: 8px;
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	li > span:first-child {
		height: 22px;
		display: grid;
		place-items: center;
	}

	.actions {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding-top: 8px;
		border-top: 1px solid var(--divider);
	}

	/* Their icons start where the rest does. */
	.actions .text-link {
		margin-left: -4px;
	}
</style>
