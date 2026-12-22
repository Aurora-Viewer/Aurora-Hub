import { createHash, randomBytes, randomInt } from 'node:crypto';

// What a browser keeps is random, and the database only has its fingerprint: a copy of the database
// lets nobody in.

export function newSecret(): string {
	return randomBytes(32).toString('base64url');
}

export function fingerprint(secret: string): string {
	return createHash('sha256').update(secret).digest('hex');
}

export function newCode(): string {
	return String(randomInt(1_000_000)).padStart(6, '0');
}
