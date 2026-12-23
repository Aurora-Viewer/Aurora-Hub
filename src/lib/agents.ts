// How a member lets an AI agent use the hub (docs/SPEC.md, section 11), shared by the page and the
// server.

/** How many days a token works. */
export const TOKEN_LASTS = [30, 90, 365] as const;
export type TokenLasts = (typeof TOKEN_LASTS)[number];
export const USUAL_LASTS: TokenLasts = 90;

/** Of one person, at the same time. */
export const MOST_TOKENS = 10;
export const LONGEST_TOKEN_NAME = 40;

/** One of their tokens, without the token: nobody sees it a second time. */
export interface TokenRow {
	id: string;
	/** What its owner calls the agent. */
	name: string;
	writes: boolean;
	endsAt: Date;
	lastUsedAt: Date | null;
}

/** What the last button of the page did, or why it did not. */
export type TokenAnswer =
	/** The only time it is shown. */
	| { did: 'made'; token: string; name: string }
	| { did: 'stopped'; id: string; name: string }
	| { did: 'back'; name: string }
	| { why: 'name' | 'many' | 'late' | 'failed' };

/** The programs the page says how to connect. */
export const AGENT_KINDS = ['claude', 'other', 'script'] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

/** One thing agents can do, as the page that lists them shows it. */
export interface ToolLine {
	name: string;
	title: string;
	about: string;
	method: string;
	/** "/api/v1/tasks/{task}" */
	path: string;
	writes: boolean;
	takes: { name: string; about: string; needed: boolean }[];
}
