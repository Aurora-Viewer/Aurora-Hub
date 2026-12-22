import type { IncomingHttpHeaders } from 'node:http';
import { request as speakHttps } from 'node:https';
import { join } from 'node:path';

// How the hub speaks to another site. It has no network: for each site it may reach, the server has
// a file that leads there and nowhere else (server/units/aurora-hub-out@.socket). The hub speaks
// https through it, so nobody on the way reads what is said.

export interface Asked {
	method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
	path: string;
	headers?: Record<string, string>;
	body?: string;
	/** How long the hub waits for the answer, in milliseconds. */
	patience?: number;
}

export interface Answered {
	status: number;
	headers: IncomingHttpHeaders;
	text: string;
}

export type WayOut = (host: string, asked: Asked) => Promise<Answered>;

/** The site did not answer, or not in time. */
export class SiteAway extends Error {}

const PATIENCE = 10_000;
/** An answer is read up to here: what is longer is not for the hub. */
const LONGEST = 8 * 1024 * 1024;

/** The ways out of a folder. Always https: only the tests speak without it. */
export function throughFiles(folder: string, request = speakHttps): WayOut {
	return (host, { method, path, headers, body, patience = PATIENCE }) =>
		new Promise((resolve, reject) => {
			const away = (reason: unknown) => {
				reject(new SiteAway(`${host} did not answer`, { cause: reason }));
			};
			const asked = request(
				{
					socketPath: join(folder, host),
					host,
					servername: host,
					method,
					path,
					headers: {
						host,
						'user-agent': 'aurora-hub',
						...(body !== undefined && { 'content-length': String(Buffer.byteLength(body)) }),
						...headers
					},
					signal: AbortSignal.timeout(patience)
				},
				(answer) => {
					const parts: Buffer[] = [];
					let size = 0;
					answer.on('data', (part: Buffer) => {
						size += part.length;
						if (size > LONGEST) answer.destroy(new Error('Too long'));
						else parts.push(part);
					});
					answer.on('error', away);
					answer.on('end', () => {
						const { statusCode = 0, headers } = answer;
						resolve({ status: statusCode, headers, text: Buffer.concat(parts).toString('utf8') });
					});
				}
			);
			asked.on('error', away);
			asked.end(body);
		});
}
