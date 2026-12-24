import type { Block } from './writing/written.ts';

// The AI of the hub (docs/SPEC.md, section 6), shared by the pages and the server.

/** What the last press in Settings did, or why it did not. */
export type AiCame = 'connected' | 'key' | 'credit' | 'silent' | 'disconnected';

/** What Settings says of it. */
export type AiState =
	/** This server has no way to it: docs/SERVER.md. */
	| { is: 'unreachable' }
	| { is: 'none' }
	| {
			is: 'connected';
			/** The end of the key, for whoever has several. */
			end: string;
			/** This month, in dollars. */
			spent: number;
			/** Why it does nothing now. The hub goes on with the words. */
			trouble?: 'key' | 'credit' | 'silent' | 'spent';
	  };

/** The posts from before the hub, which a founder has the AI compare with all the others. */
export interface ImportedLooks {
	/** How many of them had their turn, and how many did not. */
	done: number;
	left: number;
	/** About what those cost, in whole dollars. Only while it does not go on. */
	cost: number;
	/** How many pairs it proposed. */
	pairs: number;
	goesOn: boolean;
}

/** A post that is in another language, in English. Only the team gets it. */
export interface InEnglish {
	title: string;
	/** The beginning of its text, where only that is shown. */
	excerpt: string;
	written: Block[];
	steps: Block[];
	why: Block[];
}

/** Whether a title says enough to look for the same thing in other words. */
export function saysEnough(title: string): boolean {
	const signs = [...title.trim()];
	// A Japanese word is one or two signs.
	const wide = signs.filter((one) => /[\p{Lo}]/u.test(one)).length;
	return signs.length + wide * 2 >= 12;
}
