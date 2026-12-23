import Anthropic from '@anthropic-ai/sdk';
import { SiteAway, type WayOut } from '../way-out.ts';

// Speaking to Claude, through the hub's own way out. Every question gets its answer as fields, and
// whatever goes wrong becomes one of two things: "away", which passes, or "refused", which needs a
// founder.

export const HOST = 'api.anthropic.com';

/** The models, and what a question costs: in millionths of a dollar for each token. */
export const MODELS = {
	/** Compares, looks and writes. */
	sonnet: {
		id: 'claude-sonnet-5-6',
		price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 }
	},
	/** Goes through a long list for twenty times less. Over 100,000 tokens it would cost more than this. */
	haiku: {
		id: 'claude-haiku-5-5',
		price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 }
	}
};

/** Claude will not answer until a founder does something: the key is wrong, or nothing is left on it. */
export class AiRefused extends Error {
	readonly why: 'key' | 'credit';
	constructor(why: 'key' | 'credit', cause: unknown) {
		super(`Claude refuses: ${why}`, { cause });
		this.why = why;
	}
}

/** The package speaks as a browser does; the hub goes through the file that leads to that site. */
const through =
	(out: WayOut, patience: number): typeof fetch =>
	async (address, init) => {
		const { host, pathname, search } = new URL(address instanceof Request ? address.url : address);
		const { status, headers, text } = await out(host, {
			method: init?.method === 'POST' ? 'POST' : 'GET',
			path: `${pathname}${search}`,
			headers: Object.fromEntries(new Headers(init?.headers)),
			...(typeof init?.body === 'string' && { body: init.body }),
			patience
		});
		const given = new Headers();
		for (const [name, value] of Object.entries(headers)) given.set(name, String(value));
		return new Response(text, { status, headers: given });
	};

const open = (out: WayOut, key: string, patience: number, maxRetries = 0) =>
	new Anthropic({
		apiKey: key,
		authToken: null,
		baseURL: `https://${HOST}`,
		fetch: through(out, patience),
		timeout: patience,
		maxRetries,
		// A question holds what people wrote: it never goes in a log.
		logLevel: 'off'
	});

function read(reason: unknown): unknown {
	if (reason instanceof Anthropic.AuthenticationError) return new AiRefused('key', reason);
	if (reason instanceof Anthropic.PermissionDeniedError) return new AiRefused('key', reason);
	if (reason instanceof Anthropic.APIError) {
		if (/credit balance/i.test(reason.message)) return new AiRefused('credit', reason);
		return new SiteAway(`Claude did not answer: ${String(reason.status ?? 'nothing')}`, {
			cause: reason
		});
	}
	return reason;
}

/** Whether a key opens the models. It costs nothing. */
export async function tryKey(out: WayOut, key: string): Promise<void> {
	try {
		const { models } = open(out, key, 10_000);
		await Promise.all(Object.values(MODELS).map(({ id }) => models.retrieve(id)));
	} catch (reason) {
		throw read(reason);
	}
}

export interface Question {
	model?: keyof typeof MODELS;
	/** What Claude has to do. */
	task: string;
	/** What is the same from one question to the next: it is kept for a few minutes, and costs less. */
	known?: string;
	/** WebP, each one after its number: "Picture 1". */
	pictures?: Uint8Array[];
	asked: string;
	/** The fields of the answer, as a JSON schema. */
	fields: Record<string, unknown>;
	/** How much it thinks first. */
	effort?: 'low' | 'medium';
	/** The most it says, in tokens, what it thinks included. */
	longest?: number;
	/** How long someone waits for it, in milliseconds. */
	patience: number;
}

function readJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

const asBlocks = (small: Uint8Array, turn: number) => [
	{ type: 'text' as const, text: `Picture ${String(turn + 1)}:` },
	{
		type: 'image' as const,
		source: {
			type: 'base64' as const,
			media_type: 'image/webp' as const,
			data: Buffer.from(small).toString('base64')
		}
	}
];

/** Asks once. No answer when it was cut or declined, but it cost something all the same. */
export async function askClaude(
	out: WayOut,
	key: string,
	{
		model = 'sonnet',
		task,
		known,
		pictures = [],
		asked,
		fields,
		effort = 'medium',
		longest = 4000,
		patience
	}: Question
): Promise<{ answer: unknown; cost: number }> {
	const { id, price } = MODELS[model];
	try {
		const { content, stop_reason, usage } = await open(out, key, patience).beta.messages.create({
			model: id,
			max_tokens: longest,
			system: [
				{ type: 'text', text: task },
				...(known
					? [{ type: 'text' as const, text: known, cache_control: { type: 'ephemeral' as const } }]
					: [])
			],
			messages: [
				{
					role: 'user',
					content: [...pictures.flatMap(asBlocks), { type: 'text', text: asked }]
				}
			],
			output_config: { effort, format: { type: 'json_schema', schema: fields } },
			// Another model of the same price answers what this one declines. Haiku has none.
			...(model === 'sonnet' && {
				betas: ['server-side-fallback-2026-07-01'],
				fallbacks: 'default'
			})
		});
		const cost =
			usage.input_tokens * price.input +
			usage.output_tokens * price.output +
			(usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
			(usage.cache_read_input_tokens ?? 0) * price.cacheRead;
		const said = content.find((one) => one.type === 'text')?.text;
		if (stop_reason !== 'end_turn' || !said) return { answer: undefined, cost };
		return { answer: readJson(said), cost };
	} catch (reason) {
		throw read(reason);
	}
}
