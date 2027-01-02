import { readTyped } from '../../board.ts';
import { Refused } from './refused.ts';

// What a tool takes: one list says it to the agents, to the page that lists the tools and to the
// server, which reads what came against it.

type Kind =
	| { is: 'text'; most: number }
	/** The number of something of the hub, from 1. `none` lets 0 say "no more". */
	| { is: 'number'; most?: number; none?: true }
	| { is: 'choice'; of: readonly string[] }
	| { is: 'yes-no' }
	/** Some short texts, like the names of labels. */
	| { is: 'texts'; most: number }
	/** The numbers of some things of the hub, each once. */
	| { is: 'numbers'; most: number };
export type Take = Kind & { about: string; needed?: true };
export type Takes = Readonly<Record<string, Take>>;

type Read<One extends Take> = One extends { is: 'choice'; of: readonly (infer Each)[] }
	? Each
	: One extends { is: 'number' }
		? number
		: One extends { is: 'yes-no' }
			? boolean
			: One extends { is: 'texts' }
				? string[]
				: One extends { is: 'numbers' }
					? number[]
					: string;
/** What came, once it was read. */
export type Taken<All extends Takes> = {
	[Name in keyof All]: All[Name] extends { needed: true }
		? Read<All[Name]>
		: Read<All[Name]> | undefined;
};

/** The most that one request gives of a list that can be read whole. */
export const MOST_AT_ONCE = 500;
/** What a list takes when a script can go through all of it. */
export const GO_THROUGH = {
	after: {
		is: 'number',
		none: true,
		about:
			'To go through all of it by number: 0, then the "next" of each answer, until there is none.'
	},
	texts: { is: 'yes-no', about: 'With the whole text of each one.' }
} as const satisfies Takes;

/** The most the database can count. */
const MOST = 2 ** 31 - 1;
const LONGEST_SHORT = 60;

/** How JSON Schema says it, for MCP and for the description of the REST API. */
export function schemaOf(take: Take): Record<string, unknown> {
	const { about: description } = take;
	switch (take.is) {
		case 'text':
			return { type: 'string', maxLength: take.most, description };
		case 'number':
			return {
				type: 'integer',
				minimum: take.none ? 0 : 1,
				maximum: take.most ?? MOST,
				description
			};
		case 'choice':
			return { type: 'string', enum: take.of, description };
		case 'yes-no':
			return { type: 'boolean', description };
		case 'texts': {
			const items = { type: 'string', maxLength: LONGEST_SHORT };
			return { type: 'array', items, maxItems: take.most, description };
		}
		case 'numbers': {
			const items = { type: 'integer', minimum: 1, maximum: MOST };
			return { type: 'array', items, maxItems: take.most, description };
		}
	}
}

export const schemaOfAll = (takes: Takes): Record<string, unknown> => {
	const needed = Object.entries(takes).flatMap(([name, { needed }]) => (needed ? [name] : []));
	return {
		type: 'object',
		properties: Object.fromEntries(
			Object.entries(takes).map(([name, take]) => [name, schemaOf(take)])
		),
		...(needed.length > 0 && { required: needed }),
		additionalProperties: false
	};
};

const wrong = (name: string, what: string) => new Refused(400, `"${name}" ${what}.`);

const isWhole = (given: unknown, least: number, most: number): given is number =>
	typeof given === 'number' && Number.isInteger(given) && given >= least && given <= most;

function readOne(name: string, take: Take, given: unknown): unknown {
	switch (take.is) {
		case 'text': {
			if (typeof given !== 'string') throw wrong(name, 'is not a text');
			const text = readTyped(given);
			if (text.length > take.most) {
				throw wrong(name, `is longer than ${String(take.most)} characters`);
			}
			if (!text && take.needed) throw wrong(name, 'is empty');
			return text;
		}
		case 'number': {
			const least = take.none ? 0 : 1;
			const most = take.most ?? MOST;
			if (!isWhole(given, least, most)) {
				throw wrong(name, `is not a whole number from ${String(least)} to ${String(most)}`);
			}
			return given;
		}
		case 'choice': {
			const found = take.of.find((one) => one === given);
			if (found === undefined) throw wrong(name, `is not one of: ${take.of.join(', ')}`);
			return found;
		}
		case 'yes-no':
			if (typeof given !== 'boolean') throw wrong(name, 'is not true or false');
			return given;
		case 'texts': {
			const all = Array.isArray(given) ? (given as unknown[]) : undefined;
			const texts = all?.filter((one) => typeof one === 'string') ?? [];
			if (!all || texts.length !== all.length) throw wrong(name, 'is not a list of texts');
			const read = [...new Set(texts.map(readTyped))].filter(Boolean);
			if (read.length > take.most || read.some((one) => one.length > LONGEST_SHORT)) {
				throw wrong(name, `is more than ${String(take.most)} short texts`);
			}
			return read;
		}
		case 'numbers': {
			const all = Array.isArray(given) ? (given as unknown[]) : undefined;
			if (!all?.every((one) => isWhole(one, 1, MOST))) {
				throw wrong(name, 'is not a list of whole numbers from 1');
			}
			const read = [...new Set(all)];
			if (read.length > take.most) throw wrong(name, `is more than ${String(take.most)} numbers`);
			return read;
		}
	}
}

/** Reads what an agent sent, or says what is wrong with it. */
export function readTaken<All extends Takes>(takes: All, given: unknown): Taken<All> {
	if (typeof given !== 'object' || given === null || Array.isArray(given)) {
		throw new Refused(400, 'What you send is an object, with a name for each value.');
	}
	const sent = new Map<string, unknown>(Object.entries(given));
	for (const name of sent.keys()) {
		if (Object.hasOwn(takes, name)) continue;
		const known = Object.keys(takes).join(', ');
		throw wrong(name, known ? `is not known here. It takes: ${known}` : 'is not known here');
	}
	return Object.fromEntries(
		Object.entries(takes).map(([name, take]) => {
			const one = sent.get(name);
			if (one === undefined || one === null) {
				if (take.needed) throw wrong(name, 'is missing');
				return [name, undefined];
			}
			return [name, readOne(name, take, one)];
		})
	) as Taken<All>;
}

/** What is in an address is text: the numbers in it are numbers again. */
export function readWords(takes: Takes, words: Iterable<[string, string]>) {
	const readNumber = (word: string) => (/^\d{1,10}$/.test(word) ? Number(word) : word);
	const read = (name: string, word: string): unknown => {
		const is = Object.hasOwn(takes, name) ? takes[name]?.is : undefined;
		if (is === 'number') return readNumber(word);
		if (is === 'numbers') return word.split(',').map(readNumber);
		if (is === 'yes-no') return word === 'true' ? true : word === 'false' ? false : word;
		return is === 'texts' ? word.split(',') : word;
	};
	return Object.fromEntries([...words].map(([name, word]) => [name, read(name, word)]));
}
