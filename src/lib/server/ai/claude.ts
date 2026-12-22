import Anthropic from '@anthropic-ai/sdk';
import { SiteAway, type WayOut } from '../way-out.ts';

// Speaking to Claude, through the hub's own way out. Every question gets its answer as fields, and
// whatever goes wrong becomes one of two things: "away", which passes, or "refused", which needs a
// founder.

export const HOST = 'api.anthropic.com';
export const MODEL = 'claude-sonnet-5-6';

/** What a question costs, in millionths of a dollar for each token of the model above. */
const PRICE = { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 };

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

/** Whether a key opens the model. It costs nothing. */
export async function tryKey(out: WayOut, key: string): Promise<void> {
	try {
		await open(out, key, 10_000).models.retrieve(MODEL);
	} catch (reason) {
		throw read(reason);
	}
}

export interface Question {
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
	try {
		const { content, stop_reason, usage } = await open(out, key, patience).beta.messages.create({
			model: MODEL,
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
			// Another model of the same price answers what this one declines.
			betas: ['server-side-fallback-2026-07-01'],
			fallbacks: 'default'
		});
		const cost =
			usage.input_tokens * PRICE.input +
			usage.output_tokens * PRICE.output +
			(usage.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite +
			(usage.cache_read_input_tokens ?? 0) * PRICE.cacheRead;
		const said = content.find((one) => one.type === 'text')?.text;
		if (stop_reason !== 'end_turn' || !said) return { answer: undefined, cost };
		return { answer: readJson(said), cost };
	} catch (reason) {
		throw read(reason);
	}
}
