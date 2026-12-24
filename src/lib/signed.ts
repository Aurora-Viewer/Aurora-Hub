import type { Kind, Signed } from './board.ts';
import type { Messages } from './i18n/en.ts';

// Who signs a post or a comment, in words: its author, or where it came from before the hub.

/** On the line under the title of a post. */
export function whoPosted(
	{ post, brought }: Messages,
	{ kind, author, origin }: Signed & { kind: Kind }
): string {
	if (author) return post.by[kind](author);
	return origin ? brought[origin] : post.byDeleted[kind];
}

/** On top of a comment. */
export function whoSaid({ comments, brought }: Messages, { author, origin }: Signed): string {
	return author ?? (origin ? brought[origin] : comments.deleted);
}
