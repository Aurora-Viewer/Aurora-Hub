import { Relay, type InWorld } from './relay.ts';

let relay: Relay | undefined;

/** The objects that call the hub. There is one hub at a time, so this lives in its memory. */
export function loginObjects(): Relay {
	if (!relay) {
		const opened = (relay = new Relay());
		process.once('SIGTERM', () => opened.close());
	}
	return relay;
}

/** Second Life, or on a PC something that plays its part. */
export async function secondLife(): Promise<InWorld> {
	if (import.meta.env.DEV) return (await import('./pretend.ts')).pretend;
	return loginObjects();
}
