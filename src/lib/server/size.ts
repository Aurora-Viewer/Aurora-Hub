// The hub takes requests of several megabytes, for the pictures (BODY_SIZE_LIMIT in Dockerfile).
// Someone who is not signed in has nothing that large to send.

/** Enough for a name, a code, or an answer of the login object. */
const SMALL = 64 * 1024;

/** Whether a request says it is small. A browser always says how much it sends. */
export function isSmall({ body, headers }: Request): boolean {
	return !body || Number(headers.get('content-length') ?? NaN) <= SMALL;
}

/** Reads a request up to a size. Nothing when it is larger, whatever it said. */
export async function readUpTo(most: number, request: Request): Promise<Buffer | undefined> {
	if (!request.body) return undefined;
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
			size += chunk.byteLength;
			if (size > most) return undefined;
			chunks.push(chunk);
		}
		return Buffer.concat(chunks);
	} catch {
		return undefined;
	}
}

/** Reads the JSON of a small request. Nothing when it is larger, or not JSON. */
export async function readSmallJson(request: Request): Promise<unknown> {
	try {
		return JSON.parse((await readUpTo(SMALL, request))?.toString('utf8') ?? '');
	} catch {
		return undefined;
	}
}
