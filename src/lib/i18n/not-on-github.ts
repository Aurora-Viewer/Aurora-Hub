import type { Subject } from '../github.ts';
import type { Messages } from './en.ts';

interface About {
	/** What has this issue already. */
	by?: Subject | undefined;
	/** It was for a post. */
	forPost?: boolean;
	/** What goes on during the bugfix freeze. */
	labels?: string[] | undefined;
}

/** Why something did not get its issue on GitHub, in words. Nothing when it is for another reason. */
export function notOnGitHub(
	t: Messages,
	why: string,
	{ by, forPost = false, labels = [] }: About = {}
): string | undefined {
	if (why === 'issue') return t.teamHalf.link.wrong;
	if (why === 'away') return t.teamHalf.link.away;
	if (why === 'taken' && by !== undefined) return t.teamHalf.link.taken(by, forPost);
	return why === 'frozen' ? t.freeze.stopped(labels) : undefined;
}
