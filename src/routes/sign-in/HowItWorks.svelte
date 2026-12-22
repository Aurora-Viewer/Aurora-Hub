<script lang="ts">
	import IconChat from '@tabler/icons-svelte/icons/message-circle';
	import { getI18n } from '#lib/i18n/context.ts';

	// Being logged in and typing the name are the same moment: step 1 lights up the first two lines.
	let { step }: { step: 1 | 2 } = $props();
	const i18n = getI18n();
	const how = $derived(i18n.t.signIn.how);
	const message = $derived(i18n.t.signIn.message('482\u00a0913'));
</script>

<aside aria-labelledby="how-title">
	<h2 id="how-title">{how.title}</h2>
	<ol>
		{#each how.steps as line, index (index)}
			{@const now = step === 1 ? index < 2 : index === 2}
			<li class:now aria-current={now ? 'step' : undefined}>
				<span aria-hidden="true">{index + 1}</span>{line}
			</li>
		{/each}
	</ol>
	<figure>
		<figcaption>
			<span><IconChat size={18} aria-hidden="true" />{how.chat}</span>
			<span class="tag">{step === 1 ? how.example : how.look}</span>
		</figcaption>
		<p><span>[18:41]</span> toma.kestrel: {how.before[0]}</p>
		<p><span>[18:41]</span> sable.moss: {how.before[1]}</p>
		<p class="code"><span>[18:42]</span> <strong>Aurora Hub Login:</strong> {message}</p>
	</figure>
</aside>

<style>
	aside {
		flex: 1 1 400px;
		min-width: 0;
		padding: clamp(20px, 3vw, 32px);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	h2 {
		font-size: 17px;
		line-height: 26px;
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: 16px;
		margin-top: 16px;
	}

	li {
		display: flex;
		gap: 14px;
		color: var(--text-2);
	}

	li span {
		flex: none;
		width: 20px;
		color: var(--text-3);
		font-weight: 600;
	}

	.now {
		color: var(--text);
	}

	figure {
		margin: 16px 0 0 34px;
		padding-bottom: 14px;
		border-radius: var(--radius);
		background: var(--field);
		font-size: 15px;
		line-height: 24px;
	}

	figcaption {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 12px;
		margin-bottom: 14px;
		padding: 10px 16px;
		border-bottom: 1px solid var(--divider);
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		font-weight: 600;
	}

	figcaption span {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.tag {
		color: var(--violet-text);
	}

	p {
		margin: 0 8px;
		padding: 3px 8px;
		color: var(--text-3);
	}

	p span {
		font-variant-numeric: tabular-nums;
	}

	.code {
		padding-block: 6px;
		border-radius: var(--radius);
		background: var(--violet-soft);
		color: var(--text-2);
	}

	strong {
		color: var(--text);
		font-weight: 600;
	}

	@media (max-width: 520px) {
		figure {
			margin-left: 0;
		}
	}
</style>
