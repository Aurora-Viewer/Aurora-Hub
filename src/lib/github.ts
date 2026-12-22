// The GitHub side of the hub (docs/SPEC.md, section 8), shared by the pages and the server.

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
