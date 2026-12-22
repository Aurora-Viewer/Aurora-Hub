import { defineParams } from '@sveltejs/kit/params';
import { BOARDS, PICTURE_SIZES, type Board, type PictureSize } from './lib/board.ts';

/** Pages the header and the footer lead to, and that later pieces of the hub fill in. */
const SOON = ['help', 'privacy', 'legal'] as const;

export const params = defineParams({
	board: (value): Board | undefined => BOARDS.find((board) => board === value),
	number: (value) => {
		if (/^[1-9][0-9]{0,8}$/.test(value)) return Number(value);
	},
	uuid: (value) => {
		if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)) return value;
	},
	size: (value): PictureSize | undefined => PICTURE_SIZES.find((size) => size === value),
	soon: (value): (typeof SOON)[number] | undefined => SOON.find((page) => page === value)
});
