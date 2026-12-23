import type { Thing } from './work.ts';

// The GitHub side of the hub (docs/SPEC.md, section 8), shared by the pages and the server.

/** What an issue can be about: a post, by its number, a task or an epic. */
export type Subject = Thing | { epic: number };

/** Whose app it is. */
export const ORGANIZATION = 'Aurora-Viewer';

/** How it went, once back from GitHub or after "Disconnect". */
export const GITHUB_CAME = ['connected', 'several', 'failed', 'disconnected'] as const;
export type GitHubCame = (typeof GITHUB_CAME)[number];

/** What Settings says of GitHub. */
export type GitHubState =
	/** This server has no way to it: docs/SERVER.md. */
	| { is: 'unreachable' }
	/** What the button sends: to GitHub, which makes the app and comes back. */
	| { is: 'none'; form: { method: 'GET' | 'POST'; action: string; fields: Record<string, string> } }
	/** The app is made, but no project was chosen for it, or several were: it is for one. */
	| { is: 'no-project'; choose: string }
	| {
			is: 'connected';
			/** "Aurora-Viewer/Aurora-Viewer". */
			project: string;
			/** Its page on GitHub, where a founder changes or removes the app. */
			manage: string;
			answers: boolean;
			/** When GitHub last answered. */
			last: Date | null;
	  };

/** The issue of a post, a task or an epic, for who works with GitHub. */
export interface IssueLine {
	/** Empty until GitHub made it. */
	number: number | null;
	address: string | null;
	/** Something GitHub was not told yet, or said no to. */
	is: 'open' | 'closed' | 'waiting' | 'refused';
	/** Open, or it will be once GitHub knows. */
	open: boolean;
	/** The hub asked for it. If not, someone linked it. */
	made: boolean;
	/** Whoever asked for it can take it back. */
	undoable: boolean;
	/** Who holds it and has no GitHub account linked: nobody is assigned there. */
	unlinked: string | undefined;
	at: Date;
}

/** What the page of a task or of an epic says of GitHub, once the hub is connected to it. */
export interface OnGitHub {
	issue: IssueLine | undefined;
	/** They can have its issue created. */
	mayStart: boolean;
	/** They can tie it to an issue that is there. */
	mayLink: boolean;
	/** The bugfix freeze stops it. */
	frozen: boolean;
}

/** What the page of a task or of an epic asks about it: a new issue, or the number of one. */
export const GITHUB_ASKS = ['issue', 'issue-link'] as const;
export type GitHubAsk = (typeof GITHUB_ASKS)[number];

/** That question, when this person can answer it. */
export function readGitHubAsk(
	github: OnGitHub | undefined,
	ask: string | undefined
): GitHubAsk | undefined {
	if (ask === 'issue' && github?.mayStart) return ask;
	return ask === 'issue-link' && github?.mayLink ? ask : undefined;
}

/** Why there is no issue, or no link to it. */
export interface NotOnGitHub {
	why: 'issue' | 'away' | 'failed' | 'taken' | 'frozen';
	/** What has this issue already. */
	by?: Subject;
}

export const issueAddress = (project: string, number: number): string =>
	`https://github.com/${project}/issues/${String(number)}`;

/** How linking a GitHub account went. */
export const LINKING_CAME = ['linked', 'taken', 'failed'] as const;
export type LinkingCame = (typeof LINKING_CAME)[number];

/** What the settings of someone say of their GitHub account. */
export interface MyGitHub {
	/** Its name there. Nothing until they link one. */
	login: string | undefined;
	came: LinkingCame | undefined;
	/** They work on posts: their issues get this account. */
	holds: boolean;
	/** They answer pull requests, in their own name there. */
	reviews: boolean;
}

export const gitHubProfile = (login: string): string =>
	`https://github.com/${encodeURIComponent(login)}`;

/** The number of an issue, typed alone or in its address. */
export function readIssueNumber(text: string): number | undefined {
	const [, alone, inAddress] =
		/^#?([1-9]\d{0,8})$|^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/([1-9]\d{0,8})(?!\d)/.exec(
			text.trim()
		) ?? [];
	return Number(alone ?? inAddress) || undefined;
}
