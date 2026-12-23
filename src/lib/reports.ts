import { readTyped } from './board.ts';

// What someone tells the moderators about a post or a comment (docs/SPEC.md, section 7.1), shared by
// the pages and the server.

/** What is wrong with it. */
export const FAULTS = ['rude', 'spam', 'private', 'adult', 'other'] as const;
export type Fault = (typeof FAULTS)[number];

export const LONGEST_REPORT = 300;

export interface Report {
	fault: Fault;
	/** What they add in their own words. */
	words: string | undefined;
}

/** What became of what this person reported: nobody looked at it yet, or the team left it there. */
export type Reported = 'waits' | 'kept';

/** One report, for the moderators. */
export interface ReportLine {
	id: number;
	fault: Fault;
	words: string | null;
	by: string;
	createdAt: Date;
}

export type ReportWrong = 'fault' | 'words' | 'long';

/** A report as it was sent, or why it says too little or too much. */
export function readReport(fault: string, typed: string): Report | { why: ReportWrong } {
	const known = FAULTS.find((one) => one === fault);
	if (!known) return { why: 'fault' };
	const words = readTyped(typed);
	if (words.length > LONGEST_REPORT) return { why: 'long' };
	// "Something else" says nothing alone.
	if (known === 'other' && !words) return { why: 'words' };
	return { fault: known, words: words || undefined };
}
