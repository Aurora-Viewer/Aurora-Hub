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

/** Whether a title says enough to look for the same thing in other words. */
export function saysEnough(title: string): boolean {
	const signs = [...title.trim()];
	// A Japanese word is one or two signs.
	const wide = signs.filter((one) => /[\p{Lo}]/u.test(one)).length;
	return signs.length + wide * 2 >= 12;
}
