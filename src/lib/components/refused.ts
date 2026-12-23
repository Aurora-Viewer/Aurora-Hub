import { LONGEST_COMMENT, MOST_PICTURES } from '#lib/board.ts';
import type { Messages } from '#lib/i18n/en.ts';
import type { MessageRefused } from '#lib/requests.ts';
import type { Stopped } from '#lib/settings.ts';

/** Why someone cannot write for now, on a page that was open before. */
export const sayStopped = (t: Messages, why: Stopped): string =>
	why === 'blocked' ? t.blocks.stopped : t.maintenance.strip;

/** Why a message to the team or from it did not go. */
export function sayWhy(t: Messages, refused: MessageRefused): string {
	switch (refused.why) {
		case 'empty':
			return t.comments.empty;
		case 'long':
			return t.comments.long(LONGEST_COMMENT);
		case 'too-many':
			return t.requests.tooMany(refused.minutes);
		case 'pictures':
			return t.editor.tooManyPictures(MOST_PICTURES);
		case 'picture':
			return t.editor.wrongPicture(refused.name);
		case 'changed':
			return t.requests.changed;
		case 'read-only':
			return t.maintenance.strip;
		case 'failed':
			return t.comments.failed;
	}
}
