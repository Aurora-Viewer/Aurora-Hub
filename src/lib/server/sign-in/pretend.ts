import { ROLES, type Role } from '../../roles.ts';
import { fingerprint } from './secret.ts';
import type { InWorld } from './relay.ts';

// Sign-in on a PC, where there is no Second Life: every name exists, except "nobody", and the code
// is always the same. This file is left out of a built hub.

export const PC_CODE = '482913';

function keyOf(username: string): string {
	return fingerprint(username).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
}

export const pretend: InWorld = {
	who: (username) =>
		Promise.resolve(username === 'nobody' ? null : { key: keyOf(username), username }),
	tell: (_, text) => {
		console.log(`[local chat] Aurora Hub Login: ${text}`);
		return Promise.resolve();
	}
};

/**
 * On a PC, whoever signs in as "founder", "developer" or "qa" has that role, and so does
 * "developer.two": there can be several.
 */
export function roleOnPc(username: string): Role {
	return ROLES.find((role) => role === username.split('.')[0]) ?? 'resident';
}
