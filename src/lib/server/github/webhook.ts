import { createHmac, timingSafeEqual } from 'node:crypto';

/** Whether GitHub sent this: only it knows the secret besides the hub. */
export function isFromGitHub(secret: string, body: Buffer, signature: string | null): boolean {
	const given = Buffer.from(signature ?? '');
	const right = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
	return given.length === right.length && timingSafeEqual(given, right);
}
