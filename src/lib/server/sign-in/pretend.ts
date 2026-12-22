import { ROLES, type Role } from '../../roles.ts';
import { fingerprint } from './secret.ts';
import type { Avatar, InWorld } from './relay.ts';

// Sign-in on a PC, where there is no Second Life: every name exists, except "nobody", and the code
// is always the same. "newcomer" and "newcomer.two" have an account of three days. This file is left
// out of a built hub.

export const PC_CODE = '482913';

function keyOf(username: string): string {
	return fingerprint(username).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
}

const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

function accountOf(username: string): Partial<Avatar> {
	if (username.split('.')[0] !== 'newcomer') return { born: '2009-05-14', paymentInfo: true };
	const born = new Date(Date.now() - THREE_DAYS).toISOString().slice(0, 10);
	return { born, paymentInfo: false };
}

function say(_: string, text: string): Promise<void> {
	console.log(`[local chat] Aurora Hub Login: ${text}`);
	return Promise.resolve();
}

export const pretend: InWorld = {
	who: (username) =>
		Promise.resolve(
			username === 'nobody' ? null : { key: keyOf(username), username, ...accountOf(username) }
		),
	tell: say,
	tellLater: say,
	presence: () => ({ here: true, last: new Date() })
};

/**
 * On a PC, whoever signs in as "founder", "developer" or "qa" has that role, and so does
 * "developer.two": there can be several.
 */
export function roleOnPc(username: string): Role {
	return ROLES.find((role) => role === username.split('.')[0]) ?? 'resident';
}
