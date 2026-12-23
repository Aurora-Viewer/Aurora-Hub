/** Where the nightly backups of the hub are at, for the founders (docs/SPEC.md, section 7.11). */
export type Backups =
	/** The server never made one. */
	| { is: 'none' }
	/**
	 * What worked and does not any more is "stuck", when it no longer leaves the server, or "stopped".
	 * `last` is the last one that left it or, for "here-only" and "stopped", the last one made.
	 */
	| { is: 'safe' | 'here-only' | 'stuck' | 'stopped'; last: Date };
