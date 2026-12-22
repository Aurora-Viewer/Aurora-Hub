import { defineParams } from '@sveltejs/kit/params';
import { BOARDS, type Board } from './lib/board.ts';

/** Pages the header and the footer lead to, and that later pieces of the hub fill in. */
const SOON = ['sign-in', 'help', 'privacy', 'legal'] as const;

export const params = defineParams({
	board: (value): Board | undefined => BOARDS.find((board) => board === value),
	number: (value) => {
		if (/^[1-9][0-9]{0,8}$/.test(value)) return Number(value);
	},
	soon: (value): (typeof SOON)[number] | undefined => SOON.find((page) => page === value)
});
